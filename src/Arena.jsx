import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BackButton } from './components/MobileNav';
import { celebrate, pulseZone } from './components/GameFeel';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import axios from 'axios';
import API_BASE, { ELO_TIERS, eloTierIndex, publicName } from './config';
import { tracedFetch } from './usePerformance';
import './Arena.css';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || API_BASE; // the arena runs on the same server as the API
const BATTLE_SECONDS = 90;
const OFFER_BOT_AFTER = 20; // seconds without a rival before the practice bot is offered

// Topics (same ids the backend uses) with a champion glyph, tagline and signature skills
const TOPICS = [
  { id: 'Array', label: 'Array', level: 'Beginner', glyph: '[ ]', tag: 'The first blade every coder masters.', skills: ['Two pointers', 'Prefix sums', 'In-place swaps'] },
  { id: 'String', label: 'String', level: 'Beginner', glyph: '"ab"', tag: 'Words are weapons. Slice them fast.', skills: ['Sliding window', 'Hashing chars', 'Palindromes'] },
  { id: 'HashTable', label: 'Hash Table', level: 'Core', glyph: '#{}', tag: 'Instant lookups. Zero hesitation.', skills: ['Frequency maps', 'Two-sum tricks', 'Dedup'] },
  { id: 'LinkedList', label: 'Linked List', level: 'Core', glyph: 'o→o', tag: 'Follow the chain, never lose the head.', skills: ['Fast & slow', 'Reversal', 'Dummy nodes'] },
  { id: 'Stack', label: 'Stack', level: 'Core', glyph: '|≡|', tag: 'Last in, first to strike.', skills: ['Monotonic stack', 'Parsing', 'Undo logic'] },
  { id: 'Queue', label: 'Queue', level: 'Core', glyph: '→→', tag: 'Patience, order, and throughput.', skills: ['FIFO flow', 'Simulation', 'Level order'] },
  { id: 'Deque', label: 'Deque', level: 'Core', glyph: '⇄', tag: 'Strikes from both ends.', skills: ['Window max', '0-1 BFS', 'Double ends'] },
  { id: 'Tree', label: 'Tree', level: 'Core', glyph: '⋀', tag: 'Roots, branches, and recursion.', skills: ['Traversals', 'Depth', 'Subtrees'] },
  { id: 'BinaryTree', label: 'Binary Tree', level: 'Core', glyph: '⋀⋀', tag: 'Two children, endless puzzles.', skills: ['DFS orders', 'LCA', 'Path sums'] },
  { id: 'BST', label: 'BST', level: 'Core', glyph: '≤⋀', tag: 'Order in every branch.', skills: ['Inorder magic', 'Validate', 'Kth smallest'] },
  { id: 'Heap', label: 'Heap / PQ', level: 'Core', glyph: '△', tag: 'Always grabs the best first.', skills: ['Top K', 'Merge K', 'Scheduling'] },
  { id: 'Graph', label: 'Graph', level: 'Advanced', glyph: '◇–◇', tag: 'Everything connects. Map it.', skills: ['Adjacency', 'Cycles', 'Components'] },
  { id: 'BFS', label: 'BFS', level: 'Advanced', glyph: '◎', tag: 'Ripples outward, finds the shortest.', skills: ['Level search', 'Multi-source', 'Grids'] },
  { id: 'DFS', label: 'DFS', level: 'Advanced', glyph: '↓↓', tag: 'Dives deep before it looks back.', skills: ['Recursion', 'Islands', 'Ordering'] },
  { id: 'Backtracking', label: 'Backtracking', level: 'Advanced', glyph: '↩', tag: 'Try, fail, undo, conquer.', skills: ['Permutations', 'Pruning', 'N-Queens'] },
  { id: 'DynamicProgramming', label: 'Dynamic Programming', level: 'Advanced', glyph: 'dp[]', tag: 'Remembers every past battle.', skills: ['Memoization', 'Tabulation', 'State design'] },
  { id: 'Greedy', label: 'Greedy', level: 'Advanced', glyph: 'max', tag: 'Takes the best move, right now.', skills: ['Intervals', 'Exchange args', 'Sorting'] },
  { id: 'BinarySearch', label: 'Binary Search', level: 'Core', glyph: 'lo|hi', tag: 'Halves the battlefield each turn.', skills: ['Bounds', 'On answer', 'Rotated arrays'] },
  { id: 'SlidingWindow', label: 'Sliding Window', level: 'Core', glyph: '[▭]', tag: 'Glides across, never looks back.', skills: ['Fixed window', 'Variable window', 'Counts'] },
  { id: 'TwoPointers', label: 'Two Pointers', level: 'Core', glyph: '↑ ↑', tag: 'Two strikers closing in.', skills: ['Converging', 'Partition', 'Sorted pairs'] },
  { id: 'PrefixSum', label: 'Prefix Sum', level: 'Core', glyph: 'Σ', tag: 'Precompute once, answer instantly.', skills: ['Range sums', '2D prefix', 'Subarray sums'] },
  { id: 'Matrix', label: 'Matrix', level: 'Core', glyph: '▦', tag: 'A grid is just a battlefield.', skills: ['Spiral', 'Rotation', 'Grid walks'] },
  { id: 'Recursion', label: 'Recursion', level: 'Core', glyph: 'f(f)', tag: 'Calls on itself for backup.', skills: ['Base cases', 'Divide & conquer', 'Call stack'] },
  { id: 'BitManipulation', label: 'Bit Manipulation', level: 'Advanced', glyph: '1&0', tag: 'Fights at the level of bits.', skills: ['XOR tricks', 'Masks', 'Bit counts'] },
  { id: 'Trie', label: 'Trie', level: 'Advanced', glyph: 't·r', tag: 'Every prefix, instantly.', skills: ['Autocomplete', 'Word search', 'Prefix counts'] },
  { id: 'UnionFind', label: 'Union Find', level: 'Advanced', glyph: '∪', tag: 'Unites the scattered.', skills: ['Path compression', 'Union by rank', 'Components'] },
  { id: 'TopologicalSort', label: 'Topological Sort', level: 'Advanced', glyph: '→⊢', tag: 'Knows what must come first.', skills: ["Kahn's algorithm", 'DFS order', 'Cycle check'] },
  { id: 'ShortestPath', label: 'Shortest Path', level: 'Advanced', glyph: '⇝', tag: 'Always finds the fastest route.', skills: ['Dijkstra', 'Bellman-Ford', '0-1 weights'] },
  { id: 'SegmentTree', label: 'Segment Tree', level: 'Expert', glyph: '[⋀]', tag: 'Range queries at legendary speed.', skills: ['Range updates', 'Lazy propagation', 'Merge nodes'] },
  { id: 'Math', label: 'Math', level: 'Core', glyph: 'π', tag: 'Numbers bend to its will.', skills: ['GCD & primes', 'Modular math', 'Combinatorics'] },
];
// Questions for the practice duel: [title, question, right answer, wrong answers, explanation]
const PRACTICE = {
  Array: [
    ["Pair in a sorted array", "The array is sorted. You need two numbers that add up to a target, using O(1) extra space. What is the best running time?", "O(n)", ["O(n log n)", "O(n^2)", "O(log n)"], "One pointer at each end moves inward, so every element is looked at once."],
    ["Best stretch", "What is the largest sum of a stretch of neighbours in [-2, 1, -3, 4, -1, 2, 1, -5, 4]?", "6", ["5", "7", "9"], "The stretch 4, -1, 2, 1 adds up to 6."],
  ],
  String: [
    ["No repeats", "How long is the longest part of \"abcabcbb\" without a repeated letter?", "3", ["2", "4", "8"], "\"abc\" has three letters. Any longer part repeats one."],
    ["Anagram check", "Two words use only lowercase letters. What is the fastest reliable way to check that they are anagrams?", "Compare their letter counts", ["Sort both words", "Try every order of one word", "Compare the sums of the letter codes"], "Counting takes O(n). Sorting is slower, and equal sums do not prove anything: \"ad\" and \"bc\" have the same sum."],
  ],
  HashTable: [
    ["Worst case", "A hash table keeps collisions in linked lists. What is the worst case time for one lookup?", "O(n)", ["O(1)", "O(log n)", "O(n log n)"], "If every key lands in the same bucket, you have to walk through one long list."],
    ["Sum with a map", "How many stretches of neighbours in [1, 1, 1] add up to 2?", "2", ["1", "3", "0"], "The first two and the last two. A map of prefix sums finds them in one pass."],
  ],
  LinkedList: [
    ["Slow and fast", "A slow pointer moves one step and a fast one moves two. What do you know if they meet again?", "The list has a cycle", ["The list has an even length", "The list is sorted", "They are in the middle of the list"], "Without a cycle, the fast pointer reaches the end and never meets the slow one."],
    ["Middle of the list", "Slow and fast start at the head of 1, 2, 3, 4, 5. They move one and two steps until fast is at the last node. Where is slow?", "At 3", ["At 2", "At 4", "At 5"], "Fast goes 1, 3, 5 while slow goes 1, 2, 3."],
  ],
  Stack: [
    ["Follow the stack", "Push 1, push 2, push 3, pop, push 4, pop, pop. What is on top now?", "1", ["2", "3", "4"], "The pops remove 3, 4 and 2, so only 1 is left."],
    ["Postfix", "What is the value of the postfix expression 5 1 2 + 4 * + 3 - ?", "14", ["12", "17", "20"], "1 + 2 is 3, times 4 is 12, plus 5 is 17, minus 3 is 14."],
  ],
  Queue: [
    ["Queue from stacks", "How many stacks do you need for a queue whose operations take O(1) on average over time?", "2", ["1", "3", "One for each element"], "One stack takes new items. The other one hands them out in reverse order."],
    ["Ring buffer", "A ring buffer has slots 0 to 4. The front is at slot 3 and it holds 4 items. Which slot gets the next item?", "2", ["0", "1", "4"], "(3 + 4) % 5 is 2."],
  ],
  Deque: [
    ["Window maximum", "The window has size 3 and slides over [1, 3, -1, -3, 5, 3, 6, 7]. What is the maximum of the third window?", "5", ["3", "6", "-1"], "The third window is -1, -3, 5."],
    ["0-1 BFS", "All edges cost 0 or 1. Where does 0-1 BFS put a node that it reaches through an edge of cost 0?", "At the front of the deque", ["At the back of the deque", "In a second queue", "Nowhere, it is skipped"], "The distance did not grow, so the node must be handled before the ones that are farther away."],
  ],
  Tree: [
    ["Count the edges", "A tree has 50 nodes. How many edges does it have?", "49", ["50", "51", "25"], "Every node except the root has exactly one edge to its parent."],
    ["Star shape", "One centre node is connected to 6 leaves and nothing else. How many edges are on the longest path?", "2", ["1", "3", "6"], "The path goes from one leaf to the centre and on to another leaf."],
  ],
  BinaryTree: [
    ["Full house", "How many nodes does a perfect binary tree with 5 levels have?", "31", ["32", "16", "15"], "1 + 2 + 4 + 8 + 16 is 31."],
    ["Two orders", "Preorder is A B D E C and inorder is D B E A C. What is the postorder?", "D E B C A", ["D B E C A", "E D B C A", "A C B E D"], "A is the root, B with D and E is on its left, and C is on its right."],
  ],
  BST: [
    ["In order", "You visit a binary search tree in inorder. In which order do the values come?", "From small to large", ["From large to small", "Level by level", "In the order they were inserted"], "Everything on the left is smaller and comes first, everything on the right is larger and comes last."],
    ["Find the parent", "You insert 5, 3, 8, 1, 4, 7 into an empty binary search tree, without balancing. What is the parent of 7?", "8", ["5", "4", "3"], "7 is larger than 5, so it goes right. It is smaller than 8, so it goes to the left of 8."],
  ],
  Heap: [
    ["Heap in an array", "A binary heap is stored in an array that starts at index 0. Where are the children of index 3?", "At 7 and 8", ["At 6 and 7", "At 4 and 5", "At 5 and 6"], "The children of i are at 2i + 1 and 2i + 2."],
    ["Top K", "You keep the k largest of n numbers in a heap that never holds more than k items. What is the running time?", "O(n log k)", ["O(k log n)", "O(n * k)", "O(n log n)"], "Each of the n numbers costs at most one heap operation on k items."],
  ],
  Graph: [
    ["Degrees", "An undirected graph has 7 edges. What is the sum of all node degrees?", "14", ["7", "21", "49"], "Each edge is counted at both of its ends."],
    ["Components", "A graph has nodes 0 to 5 and the edges 0-1, 1-2 and 3-4. How many connected components are there?", "3", ["2", "1", "4"], "The groups are 0, 1, 2 and 3, 4 and the single node 5."],
  ],
  BFS: [
    ["When BFS is enough", "When does plain BFS find the shortest path?", "When all edges have the same cost", ["When the graph has no cycles", "When the graph is directed", "Always"], "BFS counts edges. Different costs need Dijkstra or a similar algorithm."],
    ["Corner to corner", "An empty 3 by 3 grid allows steps up, down, left and right. What is the fewest steps from the top left to the bottom right corner?", "4", ["3", "5", "6"], "You need two steps down and two steps right."],
  ],
  DFS: [
    ["Cycle check", "You run DFS on a directed graph. What proves that there is a cycle?", "An edge to a node on the current path", ["An edge to any visited node", "A node without outgoing edges", "Two edges into the same node"], "A visited node that is already finished is fine. One that is still on the path closes a circle."],
    ["Islands", "The grid rows are 110, 001 and 101. How many islands of 1s are there, without diagonals?", "3", ["2", "4", "5"], "The two at the top, the two at the right edge, and the one at the bottom left."],
  ],
  Backtracking: [
    ["All subsets", "How many subsets does a set of 5 different items have, with the empty one?", "32", ["25", "31", "120"], "Each item is in or out: 2 * 2 * 2 * 2 * 2."],
    ["Four queens", "In how many ways can 4 queens stand on a 4 by 4 board without attacking each other?", "2", ["1", "4", "8"], "There are two solutions, and they mirror each other."],
  ],
  DynamicProgramming: [
    ["Stairs", "You climb 6 steps and take 1 or 2 at a time. How many different ways are there?", "13", ["8", "11", "21"], "The counts are 1, 2, 3, 5, 8, 13. Each one is the sum of the two before it."],
    ["Fewest coins", "The coins are 1, 3 and 4. What is the fewest coins that make 6?", "2", ["3", "4", "6"], "3 + 3. Taking the largest coin first gives 4 + 1 + 1, which is worse."],
  ],
  Greedy: [
    ["Pick meetings", "You want to attend as many meetings as possible without overlaps. Which one do you take next?", "The one that ends first", ["The one that starts first", "The shortest one", "The one with the fewest overlaps"], "An early end leaves the most room for everything after it."],
    ["Your calendar", "Meetings run 1 to 3, 2 to 4, 3 to 5 and 5 to 7. One may start when another ends. How many can you attend at most?", "3", ["2", "4", "1"], "1 to 3, 3 to 5 and 5 to 7."],
  ],
  BinarySearch: [
    ["Number of checks", "A sorted array has 1000 elements. How many of them does binary search look at, at most?", "10", ["100", "500", "32"], "2^10 is 1024, so ten halvings are enough."],
    ["Safe middle", "Which formula finds the middle without the risk of an integer overflow?", "lo + (hi - lo) / 2", ["(lo + hi) / 2", "(hi - lo) / 2", "lo / 2 + hi"], "lo + hi can be too large for the type. The difference never is, when both are valid indexes."],
  ],
  SlidingWindow: [
    ["Three in a row", "What is the largest sum of 3 neighbours in [2, 1, 5, 1, 3, 2]?", "9", ["8", "10", "7"], "5 + 1 + 3."],
    ["Shortest stretch", "What is the length of the shortest stretch in [2, 3, 1, 2, 4, 3] with a sum of at least 7?", "2", ["1", "3", "4"], "4 + 3 is 7."],
  ],
  TwoPointers: [
    ["Move which side?", "You look for the container with the most water, with one pointer at each end. Which pointer moves?", "The one at the shorter line", ["The one at the taller line", "Always the left one", "Both at once"], "The shorter line limits the water. Moving the taller one can never help."],
    ["Most water", "The lines are [1, 8, 6, 2, 5, 4, 8, 3, 7]. How much water does the best pair hold?", "49", ["56", "48", "40"], "The lines 8 and 7 are 7 apart: 7 * 7."],
  ],
  PrefixSum: [
    ["Read the sums", "The prefix sums are [0, 2, 5, 9, 14], starting with 0. What is the sum of the items at index 1 to 3?", "12", ["14", "7", "9"], "P[4] - P[1] is 14 - 2."],
    ["Many questions", "The array never changes. After O(n) preparation, what does one range sum cost?", "O(1)", ["O(log n)", "O(n)", "O(sqrt n)"], "One subtraction of two prefix sums is enough."],
  ],
  Matrix: [
    ["Rotate it", "You transpose a square matrix. What is left to do for a rotation by 90 degrees clockwise?", "Reverse every row", ["Reverse every column", "Transpose it again", "Swap the diagonals"], "Transpose, then mirror from left to right."],
    ["Flat matrix", "A matrix with 5 columns is stored row by row in one array. Where is row 2, column 3, counted from 0?", "At index 13", ["At index 11", "At index 17", "At index 10"], "2 * 5 + 3."],
  ],
  Recursion: [
    ["Trace it", "f(n) returns 1 if n <= 1, otherwise f(n - 1) + f(n - 2). What is f(5)?", "8", ["5", "13", "15"], "The values from f(0) on are 1, 1, 2, 3, 5, 8."],
    ["Hidden memory", "A function calls itself n levels deep and creates no lists. How much extra memory does it use?", "O(n)", ["O(1)", "O(log n)", "O(n^2)"], "Every open call takes a place on the call stack."],
  ],
  BitManipulation: [
    ["XOR all", "What do you get when you XOR all numbers in [4, 1, 2, 1, 2]?", "4", ["0", "1", "10"], "Equal numbers cancel each other, so only the single one is left."],
    ["Bit trick", "What does n & (n - 1) do?", "It clears the lowest 1 bit of n", ["It doubles n", "It flips all bits of n", "It keeps only the lowest 1 bit"], "Subtracting 1 flips the lowest 1 bit and everything below it."],
  ],
  Trie: [
    ["Lookup time", "A trie holds N words. How long does it take to look up a word with L letters?", "O(L)", ["O(N)", "O(N * L)", "O(log N)"], "You follow one link for each letter, no matter how many words there are."],
    ["Count the nodes", "You insert car, card, care and dog into an empty trie. How many nodes are there without the root?", "8", ["14", "9", "7"], "c, a, r, d, e make five, and d, o, g make three."],
  ],
  UnionFind: [
    ["Groups left", "There are 10 separate items. You make 6 unions, and each one joins two different groups. How many groups are left?", "4", ["6", "5", "3"], "Every such union reduces the number of groups by one."],
    ["Find the cycle", "You add edges to an undirected graph one at a time. When does an edge close a cycle?", "When both ends are already in one group", ["When both ends are in different groups", "When one end is a root", "When both groups have the same size"], "There was already a path between the two ends."],
  ],
  TopologicalSort: [
    ["Where to start", "Which nodes does Kahn's algorithm put in the queue first?", "Nodes without incoming edges", ["Nodes without outgoing edges", "The node with the most edges", "Any one node"], "Nothing has to come before them."],
    ["How many orders", "The edges are A to B, A to C, B to D and C to D. How many valid orders are there?", "2", ["1", "4", "6"], "A is first and D is last. Only B and C can change places."],
  ],
  ShortestPath: [
    ["Dijkstra's limit", "What can make Dijkstra's algorithm return a wrong answer?", "An edge with a negative cost", ["A cycle", "Two equal paths", "A very dense graph"], "It treats a node as finished, but a negative edge could still make the way to it shorter."],
    ["Cheapest way", "The roads cost A to B 4, A to C 1, C to B 2 and B to D 5. What is the cheapest way from A to D?", "8", ["9", "6", "12"], "A, C, B, D costs 1 + 2 + 5."],
  ],
  SegmentTree: [
    ["Cost of a query", "What do one range sum and one update of a single value cost in a segment tree?", "O(log n) each", ["O(1) and O(n)", "O(n) each", "O(log n) and O(n)"], "Both touch only a few nodes on each of the log n levels."],
    ["Why be lazy?", "What is lazy propagation good for?", "Updating a whole range quickly", ["Saving memory", "Sorting the leaves", "Finding the root"], "The change waits at a high node and moves down only when somebody needs it."],
  ],
  Math: [
    ["Common divisor", "What is the greatest common divisor of 48 and 18?", "6", ["3", "9", "12"], "48 % 18 is 12, 18 % 12 is 6, and 12 % 6 is 0."],
    ["Trailing zeros", "How many zeros are at the end of 25! ?", "6", ["5", "2", "10"], "Five multiples of 5 give five of them, and 25 gives one more."],
  ],
};
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const LEVEL_COLOR = { Beginner: '#3ddc97', Core: '#35c4e6', Advanced: '#f2c14e', Expert: '#ff6b6b' };
const LEVEL_RANK = { Beginner: 1, Core: 2, Advanced: 3, Expert: 4 };
// Same ELO bands as the Arena record on the profile
const PHASE = { LOBBY: 'LOBBY', WAITING: 'WAITING', FOUND: 'FOUND', BATTLE: 'BATTLE', RESULT: 'RESULT' };
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const avatarUrl = (name, photoURL) => photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'Player')}&background=random`;

function makeBolt() {
  let x = Math.random() * 600, y = Math.random() < 0.5 ? 0 : 100; let d = `M${x.toFixed(0)} ${y}`;
  const dir = y === 0 ? 1 : -1, steps = 6 + Math.floor(Math.random() * 5);
  for (let k = 0; k < steps; k++) { x += (Math.random() - 0.5) * 70; y += dir * (100 / steps) * (0.6 + Math.random() * 0.8); d += ` L${x.toFixed(0)} ${Math.max(0, Math.min(100, y)).toFixed(0)}`; }
  return d;
}

export default function Arena({ user, userData, setUserData }) {
  const navigate = useNavigate();
  const socketRef = useRef(null);
  const [phase, setPhase] = useState(PHASE.LOBBY);
  const [topic, setTopic] = useState('Array');
  const [opponent, setOpponent] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [battleId, setBattleId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(BATTLE_SECONDS);
  const [result, setResult] = useState(null);
  const [opponentMsg, setOpponentMsg] = useState('');
  const [topicFilter, setTopicFilter] = useState('All');
  const [stats, setStats] = useState(null);           // live telemetry from the server
  const [conn, setConn] = useState('connecting');     // connecting | live | offline
  const [bot, setBot] = useState(null);               // the practice bot's plan, null in a ranked battle
  const [searchSecs, setSearchSecs] = useState(0);
  const [toast, setToast] = useState('');
  const [flash, setFlash] = useState(0);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const queueRef = useRef(null), lastPractice = useRef({});
  const timerRef = useRef(null), foundTimer = useRef(null), localStart = useRef(null), searchStart = useRef(null);

  const selectedTopic = TOPICS.find((t) => t.id === topic) || TOPICS[0];
  const accent = LEVEL_COLOR[selectedTopic.level];
  const elo = userData?.elo || 1000;
  const wins = userData?.arenaWins ?? userData?.battlesWon ?? 0;
  const played = userData?.battlesPlayed || 0;
  const tierIdx = eloTierIndex(elo), tier = ELO_TIERS[tierIdx], nextTier = ELO_TIERS[tierIdx + 1];
  const tierPct = nextTier ? Math.max(2, Math.round((elo - tier[1]) / (nextTier[1] - tier[1]) * 100)) : 100;

  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(''), 2600); return () => clearTimeout(id); }, [toast]);

  // ── Submit (time measured from when this browser received the battle start) ──
  const handleSubmit = useCallback((timeout = false) => {
    if (submitted || (!bot && !socketRef.current)) return;
    setSubmitted(true);
    clearInterval(timerRef.current);
    const timeTaken = localStart.current ? Date.now() - localStart.current : BATTLE_SECONDS * 1000;
    if (bot) { // practice: decided here, nothing is saved
      const right = !timeout && selected === challenge.answer;
      const iWin = right && (!bot.right || timeTaken <= bot.timeTaken);
      setResult({
        practice: true, resultType: right || bot.right ? 'win' : 'both_wrong',
        winnerId: iWin ? user.uid : bot.right ? 'bot' : null, iWasRight: right,
        player1: { userId: user.uid, timeTaken: timeout ? null : timeTaken }, player2: { userId: 'bot', timeTaken: bot.timeTaken },
        correctAnswer: challenge.answer, explanation: challenge.explanation,
      });
      setPhase(PHASE.RESULT);
      if (iWin) celebrate();
      return;
    }
    socketRef.current.emit('arena:submit_answer', { battleId, userId: user.uid, answer: timeout ? null : selected, timeTaken });
  }, [submitted, battleId, user?.uid, selected, bot, challenge]);

  useEffect(() => {
    tracedFetch('fetch_leaderboard', () => axios.get(`${API_BASE}/leaderboard/arena`)).catch((err) => console.error('Leaderboard fetch failed:', err));
  }, []);

  // ── Socket ──
  useEffect(() => {
    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'], withCredentials: true });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConn('live');
      socket.emit('arena:lobby_join');
      if (phaseRef.current === PHASE.WAITING && queueRef.current) socket.emit('arena:join_queue', queueRef.current); // also after a lost connection
    });
    const lost = () => { setConn('offline'); setStats(null); };
    socket.on('disconnect', lost);
    socket.on('connect_error', lost);
    socket.on('arena:stats', (s) => setStats(s));
    socket.on('arena:waiting', ({ message }) => console.log(message));
    socket.on('arena:battle_start', ({ battleId: id, challenge: ch, opponent: opp }) => {
      localStart.current = Date.now();
      setBot(null); setBattleId(id); setChallenge(ch); setOpponent(opp); setTimeLeft(BATTLE_SECONDS); setSelected(null); setSubmitted(false);
      setPhase(PHASE.FOUND); pulseZone();                       // a one-second lock-on moment, then the duel
      clearTimeout(foundTimer.current);
      foundTimer.current = setTimeout(() => setPhase(PHASE.BATTLE), reduceMotion() ? 0 : 1000);
    });
    socket.on('arena:opponent_answered', ({ message }) => { setOpponentMsg(message); setTimeout(() => setOpponentMsg(''), 4000); });
    socket.on('arena:battle_result', (resultData) => {
      clearInterval(timerRef.current); clearTimeout(foundTimer.current);
      setResult(resultData); setPhase(PHASE.RESULT);
      if (resultData.winnerId === user.uid) celebrate();
      if (setUserData) {
        const myData = resultData.player1.userId === user.uid ? resultData.player1 : resultData.player2;
        const won = resultData.winnerId === user.uid, lost = resultData.winnerId && !won;
        setUserData((prev) => ({
          ...prev, elo: myData.newElo, credits: (prev?.credits || 0) + myData.credits,
          battlesPlayed: (prev?.battlesPlayed || 0) + 1,
          arenaWins: (prev?.arenaWins || 0) + (won ? 1 : 0), arenaLosses: (prev?.arenaLosses || 0) + (lost ? 1 : 0),
        }));
      }
    });
    socket.on('arena:error', ({ message }) => { setToast(message || 'Something went wrong. Try again.'); setPhase(PHASE.LOBBY); });
    return () => { clearTimeout(foundTimer.current); socket.disconnect(); };
  }, [user?.uid, setUserData]);

  // ── Battle countdown ──
  useEffect(() => {
    if (phase !== PHASE.BATTLE) return undefined;
    timerRef.current = setInterval(() => {
      const left = Math.max(0, BATTLE_SECONDS - Math.floor((Date.now() - localStart.current) / 1000));
      setTimeLeft(left);
      if (left <= 0) { clearInterval(timerRef.current); handleSubmit(true); }
    }, 250);
    return () => clearInterval(timerRef.current);
  }, [phase, handleSubmit]);

  // Start each duel and each result at the top of the page
  useEffect(() => {
    if (phase === PHASE.BATTLE || phase === PHASE.RESULT) window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [phase]);

  // ── Search timer ──
  useEffect(() => {
    if (phase !== PHASE.WAITING) return undefined;
    searchStart.current = Date.now(); setSearchSecs(0);
    const id = setInterval(() => setSearchSecs(Math.floor((Date.now() - searchStart.current) / 1000)), 500);
    return () => clearInterval(id);
  }, [phase]);

  function joinQueue() {
    if (!socketRef.current) return;
    setPhase(PHASE.WAITING);
    queueRef.current = { userId: user.uid, displayName: publicName(user.displayName), photoURL: user.photoURL, elo, topic };
    if (socketRef.current.connected) socketRef.current.emit('arena:join_queue', queueRef.current); // otherwise it is sent on connect
  }
  function leaveQueue() {
    queueRef.current = null;
    if (socketRef.current?.connected) socketRef.current.emit('arena:leave_queue');
  }
  function cancelQueue() { leaveQueue(); setPhase(PHASE.LOBBY); }

  // ── Practice duel: always available, never ranked ──
  function startPractice() {
    leaveQueue();
    const pool = PRACTICE[topic];
    const next = lastPractice.current[topic] == null ? Math.floor(Math.random() * pool.length) : (lastPractice.current[topic] + 1) % pool.length;
    lastPractice.current[topic] = next;
    const [title, question, answer, wrong, explanation] = pool[next];
    localStart.current = Date.now();
    setBot({ right: Math.random() < 0.6, timeTaken: Math.round((25 + Math.random() * 45) * 1000) });
    setChallenge({ title, question, answer, explanation, options: shuffle([answer, ...wrong]), topic: selectedTopic.label, difficulty: 'Practice' });
    setOpponent({ displayName: 'Practice Bot', bot: true });
    setBattleId(null); setSelected(null); setSubmitted(false); setTimeLeft(BATTLE_SECONDS); setOpponentMsg('');
    setPhase(PHASE.BATTLE); pulseZone();
  }
  useEffect(() => { // the bot answers at its own time
    if (phase !== PHASE.BATTLE || !bot) return undefined;
    const id = setTimeout(() => setOpponentMsg('Practice Bot has locked its answer.'), bot.timeTaken);
    return () => clearTimeout(id);
  }, [phase, bot]);
  function backToLobby() {
    setPhase(PHASE.LOBBY); setOpponent(null); setChallenge(null); setBattleId(null); setSelected(null);
    setSubmitted(false); setTimeLeft(BATTLE_SECONDS); setResult(null); setOpponentMsg(''); setBot(null);
  }
  function chooseTopic(id) {
    if (phase !== PHASE.LOBBY) { setToast('Cancel the search to change champion'); return; }
    setTopic(id); setFlash((f) => f + 1);
  }

  // ── 3D radar + emblem while in the lobby ──
  const inLobby = phase === PHASE.LOBBY || phase === PHASE.WAITING || phase === PHASE.FOUND;
  const radarHost = useRef(null), emblemHost = useRef(null), radarRef = useRef(null);
  const accentRef = useRef(accent); accentRef.current = accent;
  useEffect(() => {
    if (!inLobby) return undefined;
    let dead = false, stopEmblem = null;
    import('./ArenaScene').then((m) => {
      if (dead) return;
      if (radarHost.current) radarRef.current = m.mountRadar(radarHost.current, accentRef.current);
      if (emblemHost.current) stopEmblem = m.mountEmblem(emblemHost.current, tier[2]);
    }).catch((e) => console.warn('Arena 3D unavailable:', e));
    return () => { dead = true; if (radarRef.current) radarRef.current.destroy(); radarRef.current = null; if (stopEmblem) stopEmblem(); };
  }, [inLobby, tier[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (radarRef.current) radarRef.current.setColor(accent); }, [accent]);
  useEffect(() => { if (radarRef.current) radarRef.current.setMode(phase === PHASE.WAITING ? 'search' : phase === PHASE.FOUND ? 'found' : 'idle'); }, [phase]);

  // ── Electric arcs on the CTA when ready ──
  const arcRefs = [useRef(null), useRef(null), useRef(null)];
  useEffect(() => {
    if (phase !== PHASE.LOBBY || reduceMotion()) return undefined;
    const id = setInterval(() => {
      arcRefs.forEach((r) => {
        const el = r.current; if (!el || Math.random() > 0.55) return;
        el.setAttribute('d', makeBolt()); el.style.transition = 'none'; el.style.opacity = 1;
        requestAnimationFrame(() => { el.style.transition = 'opacity .35s'; el.style.opacity = 0; });
      });
    }, 420);
    return () => clearInterval(id);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = topicFilter === 'All' ? TOPICS : TOPICS.filter((t) => t.level === topicFilter);
  const gridRef = useRef(null);
  const onGridKey = (e) => {
    const btns = [...gridRef.current.querySelectorAll('.ar-champ')], k = btns.indexOf(document.activeElement); if (k < 0) return;
    const cols = Math.max(1, Math.round(gridRef.current.clientWidth / (btns[0].offsetWidth + 10)));
    const n = { ArrowRight: k + 1, ArrowLeft: k - 1, ArrowDown: k + cols, ArrowUp: k - cols }[e.key];
    if (n == null) return; e.preventDefault(); if (btns[n]) btns[n].focus();
  };

  const statusTitle = phase === PHASE.WAITING ? 'SEARCHING' : phase === PHASE.FOUND ? 'LOCKED ON' : 'READY';
  const statusSub = phase === PHASE.WAITING ? (conn === 'live' ? `Looking for a rival near ELO ${elo}…` : 'Connecting to the arena server. This can take a minute.') : phase === PHASE.FOUND && opponent ? `${opponent.displayName || 'Rival'} · ELO ${opponent.elo || 1000}` : 'Pick a champion and hit Find Rival';
  const timerColor = timeLeft > 30 ? '#3ddc97' : timeLeft > 10 ? '#f2c14e' : '#ff6b6b';
  const count = (v) => (v == null ? 0 : v);
  const connText = { live: 'live', connecting: 'connecting…', offline: 'reconnecting…' }[conn];
  const offerBot = phase === PHASE.WAITING && searchSecs >= OFFER_BOT_AFTER;

  return (
    <div className="ar" style={{ '--acc': accent, '--tier': tier[2] }}>
      <div className="ar-page">
        <div className="ar-top">
          <BackButton to="/world" />
        </div>

        {inLobby && (
          <>
            <div className="ar-row1">
              <section className="ar-card ar-hero" aria-labelledby="ar-h1">
                <span className="ar-kicker"><i />REAL-TIME DSA WAR ROOM</span>
                <h1 id="ar-h1">Enter the <span>Arena</span></h1>
                <p>Pick your champion topic, match with a real opponent, and solve under pressure. Ranked 1v1: every win and loss moves your ELO.</p>
                <div className="ar-tierbox">
                  <div className="ar-emblem" ref={emblemHost} aria-hidden="true" />
                  <div>
                    <div className="ar-tiername">{tier[0].toUpperCase()} TIER</div>
                    <div className="ar-tiersub">{nextTier ? `${nextTier[1] - elo} ELO to ${nextTier[0]}` : 'Top tier reached'}</div>
                    <div className="ar-tbar" role="img" aria-label={`${tierPct}% of the way to ${nextTier ? nextTier[0] : 'the top'}`}><i style={{ width: `${tierPct}%` }} /></div>
                    <div className="ar-tlab"><span>{tier[0]} {tier[1]}</span><span>{nextTier ? `${nextTier[0]} ${nextTier[1]}` : ''}</span></div>
                    <div className="ar-ladder">{ELO_TIERS.map((t, i) => <span key={t[0]} style={{ '--c': t[2] }} className={i <= tierIdx ? 'on' : ''}>{t[0].slice(0, 3).toUpperCase()}</span>)}</div>
                  </div>
                </div>
                <div className="ar-stats">
                  <div className="ar-stat"><b style={{ color: '#f2c14e' }}>{elo}</b><small>YOUR ELO</small></div>
                  <div className="ar-stat"><b style={{ color: '#3ddc97' }}>{wins}</b><small>BATTLES WON</small></div>
                  <div className="ar-stat"><b style={{ color: '#35c4e6' }}>{played}</b><small>BATTLES PLAYED</small></div>
                </div>
              </section>

              <section className="ar-card ar-radar" aria-label="Matchmaking radar">
                <div className="hd"><span className="ar-kicker"><i />MATCHMAKING RADAR</span><span className="ar-live">{connText}</span></div>
                <div className="ar-radar3d" ref={radarHost} aria-hidden="true" />
                <div className="ar-status" role="status" style={{ position: 'relative', bottom: 'auto', marginTop: -64, marginBottom: 14 }}><b>{statusTitle}</b><span>{statusSub}</span></div>
                {stats ? (
                  <div className="ar-tele" aria-label="Live arena stats">
                    <div><small>IN THE ARENA</small><b>{count(stats.online)}</b></div>
                    <div><small>SEARCHING NOW</small><b>{count(stats.waiting)}</b>{stats.waitingTopic && <em>{(TOPICS.find((t) => t.id === stats.waitingTopic) || {}).label || stats.waitingTopic}</em>}</div>
                    <div><small>LIVE BATTLES</small><b>{count(stats.live)}</b></div>
                    <div><small>AVG WAIT</small><b>{stats.avgWaitMs != null ? mmss(stats.avgWaitMs / 1000) : 'No data'}</b></div>
                  </div>
                ) : (
                  <p className="ar-nostats">{conn === 'live' ? 'Connected. Player numbers are not available right now.' : 'Waiting for the arena server. You can practice in the meantime.'}</p>
                )}
              </section>
            </div>

            <div className="ar-sel">
              <section aria-labelledby="ar-selh">
                <div className="ar-selhd">
                  <h2 id="ar-selh">CHOOSE YOUR CHAMPION</h2>
                  <div className="ar-filters" role="group" aria-label="Filter by tier">
                    {['All', 'Beginner', 'Core', 'Advanced', 'Expert'].map((f) => <button key={f} aria-pressed={topicFilter === f} onClick={() => setTopicFilter(f)}>{f}</button>)}
                  </div>
                </div>
                <div className="ar-grid" ref={gridRef} role="group" aria-label="Battle topics" onKeyDown={onGridKey}>
                  {filtered.map((t) => (
                    <button key={t.id} className={`ar-champ${t.level === 'Expert' ? ' expert' : ''}`} style={{ '--c': LEVEL_COLOR[t.level] }} aria-pressed={topic === t.id} onClick={() => chooseTopic(t.id)}>
                      <span className="shine" /><span className="g" aria-hidden="true">{t.glyph}</span>
                      <span><b>{t.label}</b><small>{t.level.toUpperCase()}</small></span>
                    </button>
                  ))}
                </div>
              </section>

              <aside>
                <section key={flash} className={`ar-card ar-splash${flash ? ' flash' : ''}`} style={{ '--c': accent }} aria-live="polite">
                  <div className="ar-splashtop">
                    <div className="ar-bigglyph" aria-hidden="true">{selectedTopic.glyph}</div>
                    <span className="tier">{selectedTopic.level.toUpperCase()}</span>
                    <h3>{selectedTopic.label}</h3>
                    <p className="tag">{selectedTopic.tag}</p>
                  </div>
                  <div className="ar-splashbody">
                    <div className="ar-skills">{selectedTopic.skills.map((s) => <span key={s}>{s}</span>)}</div>
                    <div className="ar-diff">Difficulty <i>{[1, 2, 3, 4].map((n) => <b key={n} className={n <= LEVEL_RANK[selectedTopic.level] ? 'on' : ''} />)}</i></div>
                    <div className="ar-rules">
                      <h4>BATTLE RULES <b>{BATTLE_SECONDS} SEC</b></h4>
                      <ul><li>Fastest correct answer wins</li><li>Topic decides the challenge pool</li><li>ELO changes after every match</li><li>Winner earns credits</li></ul>
                    </div>
                  </div>
                </section>

                <div className="ar-ctawrap sticky">
                  <button className={`ar-cta${phase === PHASE.WAITING ? ' searching' : phase === PHASE.FOUND ? ' found' : ''}`}
                    onClick={phase === PHASE.LOBBY ? joinQueue : phase === PHASE.WAITING ? cancelQueue : undefined}
                    aria-label={phase === PHASE.LOBBY ? `Find rival, ranked 1v1, ${selectedTopic.label}` : phase === PHASE.WAITING ? 'Searching. Activate to cancel' : 'Rival found'}>
                    {phase === PHASE.LOBBY && <span className="sheen" />}
                    <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true"><path className="arc" ref={arcRefs[0]} /><path className="arc" ref={arcRefs[1]} /><path className="arc" ref={arcRefs[2]} /></svg>
                    <span>{phase === PHASE.LOBBY ? 'FIND RIVAL' : phase === PHASE.WAITING ? `SEARCHING ${mmss(searchSecs)}` : 'RIVAL FOUND'}</span>
                    <small>{phase === PHASE.LOBBY ? `RANKED 1V1 · ${selectedTopic.label.toUpperCase()}` : phase === PHASE.WAITING ? 'TAP TO CANCEL' : 'BATTLE STARTING…'}</small>
                  </button>
                  {phase === PHASE.FOUND && opponent && (
                    <div className="ar-found" role="status">
                      <img src={avatarUrl(opponent.displayName, opponent.photoURL)} alt="" />
                      <span><b>{opponent.displayName || 'Rival'}</b><small>ELO {opponent.elo || 1000}</small></span>
                    </div>
                  )}
                  {offerBot && <p className="ar-offer" role="status">No rival has joined yet. Play a practice duel now, or keep searching.</p>}
                  {phase !== PHASE.FOUND && <button className={`ar-btn ar-practice${offerBot ? ' on' : ''}`} onClick={startPractice}>Practice against a bot (no ELO)</button>}
                  <button className="ar-btn ar-back" onClick={() => navigate('/world')}>&larr; Back to World</button>
                </div>
              </aside>
            </div>
          </>
        )}

        {phase === PHASE.BATTLE && challenge && (
          <div className="ar-battle">
            <div className="ar-battletop">
              <div className="ar-card ar-player" style={{ '--pc': '#3ddc97' }}>
                <img src={avatarUrl(user.displayName, user.photoURL)} alt="" />
                <div><small>YOU</small><b>{user.displayName?.split(' ')[0] || 'You'}</b><span>ELO {elo}</span></div>
              </div>
              <div className="ar-card ar-timer" role="timer" aria-live="off">
                <small>TIME LEFT</small><b style={{ color: timerColor, textShadow: `0 0 26px ${timerColor}` }}>{mmss(timeLeft)}</b><small>{bot ? 'PRACTICE' : 'LIVE DUEL'}</small>
              </div>
              {opponent && (
                <div className="ar-card ar-player flip" style={{ '--pc': '#ff6b6b' }}>
                  <img src={avatarUrl(opponent.displayName, opponent.photoURL)} alt="" />
                  <div><small>OPPONENT</small><b>{opponent.bot ? 'Practice Bot' : opponent.displayName?.split(' ')[0] || 'Opponent'}</b><span>{opponent.bot ? 'Not a real player' : `ELO ${opponent.elo || 1000}`}</span></div>
                </div>
              )}
            </div>
            {opponentMsg && <div className="ar-note" role="status">{opponentMsg}</div>}
            <div className="ar-card ar-question">
              <span className="ar-kicker">{challenge.topic} · {challenge.difficulty}</span>
              <h2>{challenge.title}</h2>
              <p>{challenge.question}</p>
            </div>
            <div className="ar-options" role="group" aria-label="Answer options">
              {challenge.options.map((opt, i) => (
                <button key={i} className="ar-option" aria-pressed={selected === opt} disabled={submitted} onClick={() => setSelected(opt)}>
                  <b>{String.fromCharCode(65 + i)}.</b>{opt}
                </button>
              ))}
            </div>
            {!submitted
              ? <button className="ar-lock" disabled={!selected} onClick={() => handleSubmit(false)}>LOCK ANSWER</button>
              : <div className="ar-note" role="status">Answer locked. Waiting for your opponent…</div>}
          </div>
        )}

        {phase === PHASE.RESULT && result && (() => {
          const myData = result.player1.userId === user.uid ? result.player1 : result.player2;
          const other = result.player1.userId === user.uid ? result.player2 : result.player1;
          const isWinner = result.winnerId === user.uid, isDraw = result.resultType === 'both_wrong';
          const color = isDraw ? '#f2c14e' : isWinner ? '#3ddc97' : '#ff6b6b';
          const diff = myData.newElo - myData.oldElo, odiff = other.newElo - other.oldElo;
          return (
            <div className="ar-result">
              <div className="ar-card ar-resultcard">
                <div style={{ fontSize: 72 }} aria-hidden="true">{isDraw ? '🤝' : isWinner ? '🏆' : '💀'}</div>
                <h1 style={{ color, textShadow: `0 0 35px ${color}` }}>{isDraw ? 'DRAW' : isWinner ? 'VICTORY!' : 'DEFEATED'}</h1>
                <p style={{ color: '#a3acc2', margin: 0 }}>{result.resultType === 'forfeit' ? 'Opponent disconnected' : isDraw ? 'Both answered incorrectly' : isWinner ? 'You solved it correctly!' : result.iWasRight ? 'Correct, but the bot was faster.' : 'Better luck next time!'}</p>
                {result.practice ? <p className="ar-nostats">Practice duel: your ELO, credits and record stay the same.{myData.timeTaken ? ` Your time: ${(myData.timeTaken / 1000).toFixed(1)}s.` : ''}</p> : <>
                <div className="ar-r3">
                  <div className="ar-box"><b style={{ color: '#f2c14e' }}>+{myData.credits}</b><small>CREDITS EARNED</small></div>
                  <div className="ar-box"><b style={{ color: diff >= 0 ? '#3ddc97' : '#ff6b6b' }}>{diff >= 0 ? '+' : ''}{diff}</b><small>ELO CHANGE</small></div>
                  <div className="ar-box"><b style={{ color: '#35c4e6' }}>{myData.timeTaken ? `${(myData.timeTaken / 1000).toFixed(1)}s` : 'N/A'}</b><small>TIME TAKEN</small></div>
                </div></>}
                <div className="ar-answer"><b>Correct answer: {result.correctAnswer}</b><p>{result.explanation}</p></div>
                {!result.practice && <div className="ar-r2" style={{ marginBottom: 18 }}>
                  <div className="ar-box"><small>YOU</small><b>{myData.newElo}</b><small style={{ color: diff >= 0 ? '#3ddc97' : '#ff6b6b' }}>{diff >= 0 ? '+' : ''}{diff} ELO</small></div>
                  <div className="ar-box"><small>OPPONENT</small><b>{other.newElo}</b><small style={{ color: odiff >= 0 ? '#3ddc97' : '#ff6b6b' }}>{odiff >= 0 ? '+' : ''}{odiff} ELO</small></div>
                </div>}
                <div className="ar-r2">
                  <button className="ar-lock" onClick={result.practice ? startPractice : backToLobby}>{result.practice ? 'PRACTICE AGAIN' : 'PLAY AGAIN'}</button>
                  <button className="ar-btn" onClick={result.practice ? backToLobby : () => navigate('/world')}>{result.practice ? 'Back to the Arena' : 'Back to World'}</button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
      {toast && <div className="ar-toast" role="status">{toast}</div>}
    </div>
  );
}
