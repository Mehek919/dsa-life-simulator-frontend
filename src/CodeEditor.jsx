import React, { useState, useRef, useEffect, useMemo } from 'react';
import { BackButton } from './components/MobileNav';
import { motion, AnimatePresence } from 'framer-motion';
import Editor from '@monaco-editor/react';
import {
  DRIVER_LANGS,
  getSignature,
  makeStarter,
  canonicalInput,
  buildSource,
  splitResult,
  sameOutput,
  inputHint,
} from './runner';
import DSAShortPlayer from './components/shorts/DSAShortPlayer';

// ── Backend (Render) base URL, used by DSA Shorts ─────────────────────────────
// Use the SAME value your other components use to call the backend.
const API_BASE_URL =
  process.env.REACT_APP_API_URL ||
  process.env.REACT_APP_BACKEND_URL ||
  '';

// ── Judge0 config ──────────────────────────────────────────────────────────────
const JUDGE0_URL  = 'https://judge0-ce.p.rapidapi.com';
const JUDGE0_KEY  = process.env.REACT_APP_JUDGE0_KEY || '';
const JUDGE0_HOST = 'judge0-ce.p.rapidapi.com';

// ── Language configs ───────────────────────────────────────────────────────────
// monaco = language id used by the editor for syntax highlighting
const LANGUAGES = [
  { id: 'python3',    label: 'Python 3',   judge0Id: 71, ext: 'py',    monaco: 'python'     },
  { id: 'python2',    label: 'Python 2',   judge0Id: 70, ext: 'py',    monaco: 'python'     },
  { id: 'javascript', label: 'JavaScript', judge0Id: 63, ext: 'js',    monaco: 'javascript' },
  { id: 'typescript', label: 'TypeScript', judge0Id: 74, ext: 'ts',    monaco: 'typescript' },
  { id: 'java',       label: 'Java',       judge0Id: 62, ext: 'java',  monaco: 'java'       },
  { id: 'cpp17',      label: 'C++ 17',     judge0Id: 54, ext: 'cpp',   monaco: 'cpp'        },
  { id: 'cpp14',      label: 'C++ 14',     judge0Id: 52, ext: 'cpp',   monaco: 'cpp'        },
  { id: 'c',          label: 'C',          judge0Id: 50, ext: 'c',     monaco: 'c'          },
  { id: 'csharp',     label: 'C#',         judge0Id: 51, ext: 'cs',    monaco: 'csharp'     },
  { id: 'go',         label: 'Go',         judge0Id: 60, ext: 'go',    monaco: 'go'         },
  { id: 'rust',       label: 'Rust',       judge0Id: 73, ext: 'rs',    monaco: 'rust'       },
  { id: 'kotlin',     label: 'Kotlin',     judge0Id: 78, ext: 'kt',    monaco: 'kotlin'     },
  { id: 'swift',      label: 'Swift',      judge0Id: 83, ext: 'swift', monaco: 'swift'      },
  { id: 'ruby',       label: 'Ruby',       judge0Id: 72, ext: 'rb',    monaco: 'ruby'       },
  { id: 'php',        label: 'PHP',        judge0Id: 68, ext: 'php',   monaco: 'php'        },
  { id: 'scala',      label: 'Scala',      judge0Id: 81, ext: 'scala', monaco: 'scala'      },
  { id: 'r',          label: 'R',          judge0Id: 80, ext: 'r',     monaco: 'r'          },
  { id: 'perl',       label: 'Perl',       judge0Id: 85, ext: 'pl',    monaco: 'perl'       },
  { id: 'haskell',    label: 'Haskell',    judge0Id: 61, ext: 'hs',    monaco: 'plaintext'  },
  { id: 'lua',        label: 'Lua',        judge0Id: 64, ext: 'lua',   monaco: 'lua'        },
  { id: 'bash',       label: 'Bash',       judge0Id: 46, ext: 'sh',    monaco: 'shell'      },
  { id: 'sql',        label: 'SQL',        judge0Id: 82, ext: 'sql',   monaco: 'sql'        },
  { id: 'dart',       label: 'Dart',       judge0Id: 90, ext: 'dart',  monaco: 'dart'       },
  { id: 'elixir',     label: 'Elixir',     judge0Id: 57, ext: 'ex',    monaco: 'elixir'     },
  { id: 'clojure',    label: 'Clojure',    judge0Id: 86, ext: 'clj',   monaco: 'clojure'    },
  { id: 'fsharp',     label: 'F#',         judge0Id: 87, ext: 'fs',    monaco: 'fsharp'     },
  { id: 'erlang',     label: 'Erlang',     judge0Id: 58, ext: 'erl',   monaco: 'plaintext'  },
  { id: 'ocaml',      label: 'OCaml',      judge0Id: 65, ext: 'ml',    monaco: 'plaintext'  },
  { id: 'pascal',     label: 'Pascal',     judge0Id: 67, ext: 'pas',   monaco: 'pascal'     },
  { id: 'fortran',    label: 'Fortran',    judge0Id: 59, ext: 'f90',   monaco: 'plaintext'  },
  { id: 'cobol',      label: 'COBOL',      judge0Id: 77, ext: 'cob',   monaco: 'plaintext'  },
];

// ── Full-program starters ─────────────────────────────────────────────────────
// Used for languages without a hidden driver (see DRIVER_LANGS in runner.js) and as a
// fallback when a problem's input/output format cannot be read.
const STARTER = {
  python3: `def solution(nums):
    # Write your solution here
    pass

print(solution([1, 2, 3]))
`,
  python2: `def solution(nums):
    # Write your solution here
    pass

print solution([1, 2, 3])
`,
  javascript: `function solution(nums) {
  // Write your solution here
}

console.log(solution([1, 2, 3]));
`,
  typescript: `function solution(nums: number[]): number {
  // Write your solution here
  return 0;
}

console.log(solution([1, 2, 3]));
`,
  java: `public class Main {
  public static void main(String[] args) {
    int[] nums = {1, 2, 3};
    System.out.println(solution(nums));
  }

  static int solution(int[] nums) {
    // Write your solution here
    return 0;
  }
}
`,
  cpp17: `#include <bits/stdc++.h>
using namespace std;

int solution(vector<int>& nums) {
  // Write your solution here
  return 0;
}

int main() {
  vector<int> nums = {1, 2, 3};
  cout << solution(nums) << endl;
  return 0;
}
`,
  cpp14: `#include <bits/stdc++.h>
using namespace std;

int solution(vector<int>& nums) {
  return 0;
}

int main() {
  vector<int> nums = {1, 2, 3};
  cout << solution(nums) << endl;
  return 0;
}
`,
  c: `#include <stdio.h>

int solution(int* nums, int n) {
  // Write your solution here
  return 0;
}

int main() {
  int nums[] = {1, 2, 3};
  printf("%d\\n", solution(nums, 3));
  return 0;
}
`,
  csharp: `using System;

class Solution {
  static void Main() {
    Console.WriteLine(Solve(new int[]{1, 2, 3}));
  }

  static int Solve(int[] nums) {
    // Write your solution here
    return 0;
  }
}
`,
  go: `package main

import "fmt"

func solution(nums []int) int {
  // Write your solution here
  return 0
}

func main() {
  fmt.Println(solution([]int{1, 2, 3}))
}
`,
  rust: `fn solution(nums: Vec<i32>) -> i32 {
  // Write your solution here
  0
}

fn main() {
  println!("{}", solution(vec![1, 2, 3]));
}
`,
  kotlin: `fun solution(nums: IntArray): Int {
  // Write your solution here
  return 0
}

fun main() {
  println(solution(intArrayOf(1, 2, 3)))
}
`,
  swift: `func solution(_ nums: [Int]) -> Int {
  // Write your solution here
  return 0
}

print(solution([1, 2, 3]))
`,
  ruby: `def solution(nums)
  # Write your solution here
end

puts solution([1, 2, 3])
`,
  php: `<?php
function solution($nums) {
  // Write your solution here
  return 0;
}

echo solution([1, 2, 3]);
?>
`,
  scala: `object Main extends App {
  def solution(nums: Array[Int]): Int = {
    // Write your solution here
    0
  }
  println(solution(Array(1, 2, 3)))
}
`,
  r: `solution <- function(nums) {
  # Write your solution here
  0
}

print(solution(c(1, 2, 3)))
`,
  perl: `sub solution {
  my @nums = @_;
  # Write your solution here
  return 0;
}

print solution(1, 2, 3);
`,
  haskell: `solution :: [Int] -> Int
solution nums = 0 -- Write your solution here

main :: IO ()
main = print (solution [1, 2, 3])
`,
  lua: `function solution(nums)
  -- Write your solution here
  return 0
end

print(solution({1, 2, 3}))
`,
  bash: `#!/bin/bash
# Write your solution here
echo "Hello World"
`,
  sql: `-- Write your SQL query here
SELECT 1 AS result;
`,
  dart: `int solution(List<int> nums) {
  // Write your solution here
  return 0;
}

void main() {
  print(solution([1, 2, 3]));
}
`,
  elixir: `defmodule Solution do
  def solve(nums) do
    # Write your solution here
    0
  end
end

IO.puts Solution.solve([1, 2, 3])
`,
  clojure: `(defn solution [nums]
  ;; Write your solution here
  0)

(println (solution [1 2 3]))
`,
  fsharp: `let solution (nums: int list) =
  // Write your solution here
  0

printfn "%d" (solution [1; 2; 3])
`,
  erlang: `-module(solution).
-export([main/0]).

solution(Nums) ->
  0. %% Write your solution here

main() ->
  io:format("~w~n", [solution([1,2,3])]).
`,
  ocaml: `let solution nums =
  (* Write your solution here *)
  0

let () = Printf.printf "%d\\n" (solution [1; 2; 3])
`,
  pascal: `program Solution;
begin
  { Write your solution here }
  writeln(0);
end.
`,
  fortran: `program solution
  implicit none
  ! Write your solution here
  print *, 0
end program solution
`,
  cobol: `       IDENTIFICATION DIVISION.
       PROGRAM-ID. SOLUTION.
       PROCEDURE DIVISION.
           DISPLAY "Hello World"
           STOP RUN.
`,
};

// ── Judge0 execution ──────────────────────────────────────────────────────────
const JUDGE0_STATUS = {
  1:  'In Queue',
  2:  'Processing',
  3:  'Accepted',
  4:  'Wrong Answer',
  5:  'Time Limit Exceeded',
  6:  'Compilation Error',
  7:  'Runtime Error (SIGSEGV)',
  8:  'Runtime Error (SIGXFSZ)',
  9:  'Runtime Error (SIGFPE)',
  10: 'Runtime Error (SIGABRT)',
  11: 'Runtime Error (NZEC)',
  12: 'Runtime Error (Other)',
  13: 'Internal Error',
  14: 'Exec Format Error',
};

function b64encode(str) {
  try { return btoa(unescape(encodeURIComponent(str))); } catch { return btoa(str); }
}
function b64decode(str) {
  if (!str) return '';
  try { return decodeURIComponent(escape(atob(str))); } catch { return atob(str); }
}

async function submitToJudge0(code, langConfig, stdin = '') {
  if (!JUDGE0_KEY) throw new Error('REACT_APP_JUDGE0_KEY not set in .env');

  const submitRes = await fetch(`${JUDGE0_URL}/submissions?base64_encoded=true&wait=false`, {
    method:  'POST',
    headers: {
      'Content-Type':    'application/json',
      'X-RapidAPI-Key':  JUDGE0_KEY,
      'X-RapidAPI-Host': JUDGE0_HOST,
    },
    body: JSON.stringify({
      language_id:    langConfig.judge0Id,
      source_code:    b64encode(code),
      stdin:          b64encode(stdin),
      cpu_time_limit: 10,
      memory_limit:   256000,
    }),
  });

  if (!submitRes.ok) {
    const err = await submitRes.text();
    throw new Error(`Judge0 submit error ${submitRes.status}: ${err}`);
  }

  const { token } = await submitRes.json();
  if (!token) throw new Error('No token returned from Judge0');

  for (let i = 0; i < 15; i++) {
    await new Promise(r => setTimeout(r, 1000));

    const pollRes = await fetch(
      `${JUDGE0_URL}/submissions/${token}?base64_encoded=true&fields=status,stdout,stderr,compile_output,time,memory`,
      {
        headers: {
          'X-RapidAPI-Key':  JUDGE0_KEY,
          'X-RapidAPI-Host': JUDGE0_HOST,
        },
      }
    );

    if (!pollRes.ok) continue;
    const data = await pollRes.json();

    if (data.status?.id <= 2) continue;

    return {
      statusId:   data.status?.id,
      statusDesc: JUDGE0_STATUS[data.status?.id] || data.status?.description,
      stdout:     b64decode(data.stdout),
      stderr:     b64decode(data.stderr) || b64decode(data.compile_output),
      time:       data.time,
      memory:     data.memory,
      success:    data.status?.id === 3,
    };
  }

  throw new Error('Execution timed out after 15s');
}

// Runs the user's code once. For function-mode languages the hidden driver is attached
// here, the input is converted to one JSON value per line, and the returned value is
// separated from anything the user printed.
async function runOnce(code, langConfig, sig, rawInput) {
  const driven = !!sig && DRIVER_LANGS.has(langConfig.id);
  if (!driven) {
    const data = await submitToJudge0(code, langConfig, rawInput);
    return { ...data, userOut: data.stdout, returned: null, driven: false };
  }

  const stdin = canonicalInput(rawInput, sig);
  if (stdin === null) {
    throw new Error(`Could not read the input. Expected: ${inputHint(sig)}`);
  }
  const data = await submitToJudge0(buildSource(langConfig.id, code, sig), langConfig, stdin);
  const { userOut, returned } = splitResult(data.stdout);
  return { ...data, userOut, returned, driven: true };
}

// onEach hears about every test as soon as it is finished, so the mission stage can act it out live.
async function runTestCases(code, langConfig, sig, testCases, onEach) {
  const results = [];
  for (const tc of testCases) {
    const start = Date.now();
    try {
      const data    = await runOnce(code, langConfig, sig, tc.input);
      const elapsed = Date.now() - start;
      const actual  = data.driven ? data.returned : (data.stdout || '').trim();
      const passed  = data.driven
        ? data.success && data.returned !== null && sameOutput(tc.expected, data.returned)
        : sameOutput(tc.expected, actual);
      results.push({
        ...tc,
        output:     actual || '',
        stderr:     data.stderr,
        elapsed,
        passed,
        statusDesc: data.statusDesc,
        time:       data.time,
        memory:     data.memory,
        error:      null,
      });
    } catch (err) {
      results.push({ ...tc, output: '', stderr: '', elapsed: Date.now() - start,
        passed: false, error: err.message });
    }
    onEach?.(results[results.length - 1], results.length - 1);
  }
  return results;
}

const defaultInputFor = (problem) =>
  problem?.examples?.[0]?.input ?? problem?.testCases?.[0]?.input ?? '';

// ── Monaco editor ─────────────────────────────────────────────────────────────
const EDITOR_OPTIONS = {
  fontSize:                 14,
  fontFamily:               'var(--font-mono)',
  fontLigatures:            true,
  minimap:                  { enabled: false },
  tabSize:                  4,
  insertSpaces:             true,
  detectIndentation:        false,
  automaticLayout:          true,
  scrollBeyondLastLine:     false,
  wordWrap:                 'off',
  padding:                  { top: 12, bottom: 12 },
  renderLineHighlight:      'line',
  bracketPairColorization:  { enabled: true },
  autoClosingBrackets:      'always',
  autoIndent:               'full',
  smoothScrolling:          true,
  cursorBlinking:           'smooth',
  // Interview style: no popup autocomplete. Set to true to enable suggestions.
  quickSuggestions:         false,
  suggestOnTriggerCharacters: false,
  parameterHints:           { enabled: false },
};

function defineEvoTheme(monaco) {
  monaco.editor.defineTheme('evo-dark', {
    base:    'vs-dark',
    inherit: true,
    rules:   [],
    colors:  {
      'editor.background':                '#121828',
      'editorGutter.background':          '#0b0f1a',
      'editorLineNumber.foreground':      '#3a4a5a',
      'editorLineNumber.activeForeground': '#35c4e6',
      'editor.lineHighlightBackground':   '#111a27',
      'editorCursor.foreground':          '#35c4e6',
      'editor.selectionBackground':       '#35c4e633',
    },
  });
}

function CodeEditorPane({ code, onChange, language }) {
  const monacoLang = (LANGUAGES.find(l => l.id === language) || LANGUAGES[0]).monaco;
  return (
    <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: '#121828' }}>
      <Editor
        height="100%"
        language={monacoLang}
        value={code}
        theme="evo-dark"
        beforeMount={defineEvoTheme}
        onChange={(v) => onChange(v ?? '')}
        options={EDITOR_OPTIONS}
        loading={<div style={{ color: '#a3acc2', fontSize: 13, padding: 16 }}>Loading editor...</div>}
      />
    </div>
  );
}

// ── Output panel ──────────────────────────────────────────────────────────────
function OutputPanel({ busy, result, testResults, activeTab, onTabChange }) {
  const blockLabel = {
    color: '#a3acc2', fontSize: 10, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6,
  };
  const blockPre = {
    background:   '#121828',
    border:       '1px solid #273148',
    borderRadius: 8,
    padding:      '12px',
    color:        '#eef1f8',
    fontSize:     13,
    fontFamily:   'var(--font-mono)',
    margin:       0,
    whiteSpace:   'pre-wrap',
    wordBreak:    'break-word',
  };

  return (
    <div style={{
      display:       'flex',
      flexDirection: 'column',
      height:        '100%',
      background:    '#0b0f1a',
    }}>
      {/* Tabs */}
      <div style={{
        display:      'flex',
        borderBottom: '1px solid #273148',
        flexShrink:   0,
      }}>
        {['output', 'tests'].map(tab => (
          <button
            key={tab}
            onClick={() => onTabChange(tab)}
            style={{
              padding:       '10px 20px',
              background:    'transparent',
              border:        'none',
              borderBottom:  activeTab === tab ? '2px solid #35c4e6' : '2px solid transparent',
              color:         activeTab === tab ? '#35c4e6' : '#a3acc2',
              cursor:        'pointer',
              fontSize:      13,
              fontWeight:    600,
              textTransform: 'capitalize',
              transition:    'all 0.2s',
            }}
          >
            {tab === 'tests' && testResults
              ? `Tests (${testResults.filter(t => t.passed).length}/${testResults.length})`
              : tab}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>
        {activeTab === 'output' && (
          <div>
            {!result ? (
              <div style={{ color: '#a3acc2', fontSize: 13 }}>
                {busy ? 'Running your code...' : 'Run your code to see output here.'}
              </div>
            ) : (
              <>
                {/* Status */}
                <div style={{
                  display:      'flex',
                  alignItems:   'center',
                  gap:          8,
                  marginBottom: 12,
                  flexWrap:     'wrap',
                }}>
                  <span style={{
                    background:   result.success ? '#3ddc9722' : '#ff6b6b22',
                    border:       `1px solid ${result.success ? '#3ddc9744' : '#ff6b6b44'}`,
                    color:        result.success ? '#3ddc97' : '#ff6b6b',
                    borderRadius: 20,
                    padding:      '2px 12px',
                    fontSize:     12,
                    fontWeight:   700,
                  }}>
                    {result.success ? '✓ Accepted' : `✗ ${result.statusDesc || 'Error'}`}
                  </span>
                  {result.time && (
                    <span style={{ color: '#a3acc2', fontSize: 11 }}>⏱ {result.time}s</span>
                  )}
                  {result.memory && (
                    <span style={{ color: '#a3acc2', fontSize: 11 }}>{(result.memory / 1024).toFixed(1)} MB</span>
                  )}
                  <span style={{ color: '#a3acc2', fontSize: 11 }}>
                    {result.elapsed}ms round-trip
                  </span>
                </div>

                {/* Returned value (function mode) */}
                {result.returned != null && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={blockLabel}>Returned</div>
                    <pre style={{ ...blockPre, color: '#89ddff' }}>{result.returned}</pre>
                  </div>
                )}

                {/* stdout (anything the user printed) */}
                {result.stdout && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={blockLabel}>{result.returned != null ? 'Printed' : 'Output'}</div>
                    <pre style={blockPre}>{result.stdout}</pre>
                  </div>
                )}

                {/* stderr */}
                {result.stderr && (
                  <div>
                    <div style={{ ...blockLabel, color: '#ff6b6b' }}>Error</div>
                    <pre style={{
                      ...blockPre,
                      background: '#ff6b6b11',
                      border:     '1px solid #ff6b6b33',
                      color:      '#ff6b6b',
                    }}>
                      {result.stderr}
                    </pre>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'tests' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {!testResults || testResults.length === 0 ? (
              <div style={{ color: '#a3acc2', fontSize: 13 }}>
                {busy ? 'Running the tests...' : 'Run tests to see results here.'}
              </div>
            ) : (
              testResults.map((tc, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  style={{
                    background:   tc.passed ? '#3ddc9708' : '#ff6b6b08',
                    border:       `1px solid ${tc.passed ? '#3ddc9733' : '#ff6b6b33'}`,
                    borderRadius: 10,
                    padding:      '12px 14px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{
                      color:      tc.passed ? '#3ddc97' : '#ff6b6b',
                      fontSize:   13, fontWeight: 700,
                    }}>
                      {tc.passed ? '✓' : '✗'} Test {i + 1}
                      {tc.label ? ` - ${tc.label}` : ''}
                    </span>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {tc.time   && <span style={{ color: '#a3acc2', fontSize: 11 }}>⏱ {tc.time}s</span>}
                      {tc.memory && <span style={{ color: '#a3acc2', fontSize: 11 }}>{(tc.memory / 1024).toFixed(1)}MB</span>}
                      {!tc.passed && tc.statusDesc && (
                        <span style={{ color: '#ff6b6b', fontSize: 11 }}>{tc.statusDesc}</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {[
                      { label: 'Input',    value: tc.input    },
                      { label: 'Expected', value: tc.expected },
                      { label: 'Output',   value: tc.output || tc.stderr || '(no output)' },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <div style={{ color: '#a3acc2', fontSize: 10, fontWeight: 700,
                          textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>
                          {label}
                        </div>
                        <pre style={{
                          background:   '#121828',
                          border:       '1px solid #273148',
                          borderRadius: 6,
                          padding:      '6px 10px',
                          color:        '#c9d1e2',
                          fontSize:     12,
                          fontFamily:   'var(--font-mono)',
                          margin:       0,
                          whiteSpace:   'pre-wrap',
                          wordBreak:    'break-word',
                        }}>
                          {value}
                        </pre>
                      </div>
                    ))}
                  </div>

                  {tc.error && (
                    <div style={{ color: '#ff6b6b', fontSize: 12, marginTop: 6 }}>
                      {tc.error}
                    </div>
                  )}
                </motion.div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main CodeEditor component ─────────────────────────────────────────────────
// Phones and small tablets get one panel at a time instead of the side by side layout.
const PHONE = '(max-width: 820px)';
export function useIsPhone() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const update = () => setPhone(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return phone;
}

export default function CodeEditor({
  problem,          // { title, difficulty, description, examples, constraints, testCases, hints }
  onSubmit,         // async (code, langId, results) => { passed, total, xp, credits }
  user,
  defaultLanguage = 'python3',
  codeRef = null, // Mock Interview: the AI interviewer reads the current code from here
  hideHints = false, // when true (Mock Interview), hints button/panel are not rendered at all. Odyssey omits this prop and keeps current behavior.
  mockInterview = false, // rendered inside the interview screen, so fill the parent instead of the window
  onBack,           // optional: when provided, a "Back" button is shown above the problem title
  onAssist,         // optional: on a phone, opens the parent's hints panel (replaces the hint buttons here)
  fill = mockInterview, // fill the parent instead of the whole window
  attemptNumber = 0, // missions: the parent counts the attempts, and there is no limit
  onEvent,          // missions: hears about runs, crashes and tests, so Laura can ask about them
  coach = null,     // missions: Laura's latest words, shown above the question
  assistLabel = 'Hints', // phone: the name on the onAssist button
  stage = null,     // missions: the 3D stage, shown above the question
  onPlay,           // missions: tells the stage what happens. onPlay('end') may return a promise to wait for
}) {
  // Function signature read from the problem's examples/test cases (or problem.signature).
  const sig = useMemo(() => getSignature(problem), [problem]);

  const [langId,      setLangId]      = useState(defaultLanguage);
  const [code,        setCode]        = useState(() => makeStarter(defaultLanguage, getSignature(problem), STARTER));
  const [stdin,       setStdin]       = useState(() => (getSignature(problem) ? defaultInputFor(problem) : ''));
  const [running,     setRunning]     = useState(false);
  const [submitting,  setSubmitting]  = useState(false);
  const [result,      setResult]      = useState(null);
  const [testResults, setTestResults] = useState(null);
  const [activeOut,   setActiveOut]   = useState('output');
  const [toast,       setToast]       = useState(null);
  const [showShort,   setShowShort]   = useState(false); // DSA Short after a solve
  const MAX_ATTEMPTS = mockInterview ? 5 : 3;
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [triesHere, setAttemptsUsed] = useState(0);
  const attemptsUsed = attemptNumber ? attemptNumber - 1 : triesHere;
  const [isSolved, setIsSolved] = useState(false);
  const [leftW,       setLeftW]       = useState(40); // % width of problem panel
  const [splitV,      setSplitV]      = useState(60); // % height of editor
  const phone = useIsPhone();
  const [view, setView] = useState('problem'); // phone only: problem | code | results
  const shown = (name) => !phone || view === name;
  const draggingH = useRef(false);
  const draggingV = useRef(false);
  const drafts    = useRef({}); // per-language code, so switching language never loses work
  const work      = useRef({}); // per-problem work, so Previous and Next never lose code
  const openId    = useRef(null);
  const toastTimer = useRef(null);
  useEffect(() => { if (codeRef) codeRef.current = { code, language: langId }; }, [codeRef, code, langId]);

  const langConfig = LANGUAGES.find(l => l.id === langId) || LANGUAGES[0];
  const driven     = !!sig && DRIVER_LANGS.has(langId);
  const testCases  = problem?.testCases || [];
  const hints      = hideHints ? [] : (problem?.hints || []);
  const currentAttempt = attemptNumber || Math.min(attemptsUsed + 1, MAX_ATTEMPTS);
  const visibleHints =
    currentAttempt === 1
      ? hints.slice(0, 1)
      : hints.slice(0, 2);
  const solutionUnlocked = isSolved || attemptsUsed >= 3 || (!attemptNumber && currentAttempt >= 3);
  const canSubmit = !isSolved && (!!attemptNumber || attemptsUsed < MAX_ATTEMPTS);

  // ── Reset state when switching problems ─────────────────────────────────────
  useEffect(() => {
    if (openId.current && openId.current !== problem?.id) work.current[openId.current] = { code, langId, drafts: drafts.current, attemptsUsed, isSolved };
    openId.current = problem?.id || null;
    const saved = work.current[problem?.id];
    drafts.current = saved?.drafts || {};
    if (saved) setLangId(saved.langId);
    setCode(saved ? saved.code : makeStarter(langId, sig, STARTER));
    setStdin(sig ? defaultInputFor(problem) : '');
    setAttemptsUsed(saved?.attemptsUsed || 0);
    setIsSolved(!!saved?.isSolved);
    setShowSolution(false);
    setShowHint(false);
    setView('problem');
    setResult(null);
    setTestResults(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem?.id]);

  // ── Language change ──────────────────────────────────────────────────────
  const handleLangChange = (id) => {
    drafts.current[langId] = code;
    setLangId(id);
    setCode(drafts.current[id] ?? makeStarter(id, sig, STARTER));
    setResult(null);
    setTestResults(null);
  };

  // ── Run code ─────────────────────────────────────────────────────────────
  const handleRun = async () => {
    onPlay?.('run');
    setRunning(true);
    setView('results'); setActiveOut('output');
    setResult(null);
    const start = Date.now();
    try {
      const input   = driven && !stdin.trim() ? defaultInputFor(problem) : stdin;
      const data    = await runOnce(code, langConfig, sig, input);
      const elapsed = Date.now() - start;
      setResult({
        success:    data.success,
        stdout:     data.userOut,
        returned:   data.returned,
        stderr:     data.stderr,
        elapsed,
        statusDesc: data.statusDesc,
        time:       data.time,
        memory:     data.memory,
      });
      setActiveOut('output');
      onPlay?.(data.success ? 'ran' : 'crashed');
      onEvent?.(data.success ? 'ran' : 'crashed', data.success ? '' : (data.stderr || data.statusDesc || '').slice(-600));
    } catch (err) {
      onPlay?.('stopped');
      setResult({ success: false, stdout: '', stderr: err.message, elapsed: Date.now() - start });
      setActiveOut('output');
    } finally {
      setRunning(false);
    }
  };

  // ── Run tests ─────────────────────────────────────────────────────────────
  const handleTest = async () => {
    if (!testCases.length) {
      showToast('No test cases defined for this problem.', 'warn');
      return;
    }
    setRunning(true);
    setTestResults(null);
    setView('results'); setActiveOut('tests');
    onPlay?.('start', { total: testCases.length });
    try {
      const results = await runTestCases(code, langConfig, sig, testCases, (r, index) => onPlay?.('test', { r, index }));
      onPlay?.('end', { passed: results.filter(r => r.passed).length });
      setTestResults(results);
      const passed = results.filter(r => r.passed).length;
      const bad = results.findIndex(r => !r.passed);
      if (bad < 0) onEvent?.('passed', `All ${results.length} tests passed.`);
      else if (!results[bad].error) {
        const r = results[bad];
        onEvent?.(r.stderr ? 'crashed' : 'tested', r.stderr ? r.stderr.slice(-600)
          : `${passed} of ${results.length} tests passed. Test ${bad + 1} failed: for ${String(r.input).slice(0, 160)} we expect ${String(r.expected).slice(0, 100)}, but your code gave ${String(r.output || 'nothing').slice(0, 100)}.`);
      }
      showToast(
        passed === results.length
          ? `✓ All ${results.length} tests passed!`
          : `${passed}/${results.length} tests passed`,
        passed === results.length ? 'success' : 'error'
      );
    } catch (err) {
      showToast('Test runner failed: ' + err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleSubmit = async () => {
    if (!onSubmit) return;
    if (!canSubmit && mockInterview) return;
    if (!canSubmit) {
      setShowSolution(true);
      showToast('Maximum 3 attempts used. Solution is unlocked.', 'warn');
      return;
    }

    const submittedId = problem?.id;
    setSubmitting(true);
    setView('results'); setActiveOut('tests');
    if (testCases.length) onPlay?.('start', { total: testCases.length, submit: true });
    try {
      const results = testCases.length
        ? await runTestCases(code, langConfig, sig, testCases, (r, index) => onPlay?.('test', { r, index }))
        : [];
      const show = onPlay?.('end', { passed: results.filter(r => r.passed).length, submit: true }); // the ending plays while the result is saved

      // The code runner itself was unreachable: say so, and don't use up an attempt.
      if ((mockInterview || attemptNumber) && results.length && results.every(r => r.error && !r.error.startsWith('Could not read'))) {
        throw new Error(results[0].error);
      }

      if (openId.current === submittedId) {
        setTestResults(results);
        setActiveOut('tests');
      }

      const res = await onSubmit(code, langId, results);
      await show;
      const passed = !!res?.passed;
      const nextAttemptsUsed = attemptsUsed + 1;

      // Moved to another problem while this was being checked: record it on the right one.
      if (openId.current !== submittedId) {
        const w = work.current[submittedId];
        if (w) work.current[submittedId] = { ...w, attemptsUsed: nextAttemptsUsed, isSolved: w.isSolved || passed };
        if (mockInterview) showToast(res?.message || 'Submitted.', passed ? 'success' : 'info');
        return;
      }

      setAttemptsUsed(nextAttemptsUsed);

      // Interviews: no XP, hints or solution here. The interview screen words the message.
      if (mockInterview) {
        if (passed) setIsSolved(true);
        showToast(res?.message || 'Submitted.', passed ? 'success' : 'info');
        return;
      }

      if (passed) {
        setIsSolved(true);
        showToast(
          `Accepted! +${res.xp || 0} XP +${res.credits || 0} Credits`,
          'success'
        );
        // Odyssey only: Mock Interview passes hideHints, so no short there.
        if (!hideHints && problem?.id) setShowShort(true);
        return;
      }

      if (attemptNumber) return; // the mission shows its own result screen

      if (nextAttemptsUsed >= MAX_ATTEMPTS) {
        setShowSolution(true);
        showToast('3 attempts used. Solution unlocked.', 'warn');
        return;
      }

      showToast(
        `✗ Wrong Answer, Attempt ${nextAttemptsUsed}/${MAX_ATTEMPTS}. ${
          nextAttemptsUsed === 1
            ? 'Hint 1 unlocked.'
            : 'Hint 2 unlocked.'
        }`,
        'error'
      );
    } catch (err) {
      showToast('Submission failed: ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Toast ─────────────────────────────────────────────────────────────────
  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    clearTimeout(toastTimer.current); // an older message must not hide a newer one
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };

  // ── Drag to resize panels ─────────────────────────────────────────────────
  useEffect(() => {
    const onMove = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      if (draggingH.current) {
        const pct = (clientX / window.innerWidth) * 100;
        setLeftW(Math.min(65, Math.max(25, pct)));
      }
      if (draggingV.current) {
        const container = document.getElementById('right-panel');
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const pct  = ((clientY - rect.top) / rect.height) * 100;
        setSplitV(Math.min(80, Math.max(20, pct)));
      }
    };
    const onUp = () => { draggingH.current = false; draggingV.current = false; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup',   onUp);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend',  onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup',   onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend',  onUp);
    };
  }, []);

  const diffColor = {
    Easy:   '#3ddc97', Medium: '#f2c14e', Hard: '#ff6b6b',
    easy:   '#3ddc97', medium: '#f2c14e', hard: '#ff6b6b',
  }[problem?.difficulty] || '#888';

  return (
    <div style={{
      display:    'flex',
      flexDirection: phone ? 'column' : 'row',
      height:     fill ? '100%' : phone ? '100dvh' : '100vh',
      background: '#0b0f1a',
      fontFamily: 'var(--font-ui)',
      overflow:   'hidden',
      color:      '#eef1f8',
      position:   'relative',
    }}>

      {/* ── Phone: Back and the three views ── */}
      {phone && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderBottom: '1px solid #273148', background: '#121828', flexShrink: 0 }}>
          {onBack && <BackButton onClick={onBack} />}
          <div role="tablist" aria-label="Views" style={{ flex: 1, display: 'flex', minWidth: 0 }}>
            {[['problem', 'Problem'], ['code', 'Code'], ['results', 'Results']].map(([id, name]) => (
              <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
                style={{
                  flex: 1, minWidth: 0, minHeight: 44, padding: '0 4px', background: 'transparent', border: 'none', cursor: 'pointer',
                  borderBottom: `2px solid ${view === id ? '#35c4e6' : 'transparent'}`, color: view === id ? '#35c4e6' : '#a3acc2',
                  fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
                }}>
                {name}
              </button>
            ))}
          </div>
        </div>
      )}

      {phone && coach}
      {phone && stage && <div style={{ flexShrink: 0, height: 190, display: view === 'code' ? 'none' : 'block' }}>{stage}</div>}

      {/* ── Left panel: Problem ── */}
      <div style={{
        width:         phone ? '100%' : `${leftW}%`,
        flex:          phone ? 1 : undefined,
        minHeight:     0,
        flexShrink:    0,
        display:       shown('problem') ? 'flex' : 'none',
        flexDirection: 'column',
        borderRight:   '1px solid #273148',
        overflow:      'hidden',
      }}>
        {!phone && stage && <div style={{ flexShrink: 0, height: 'clamp(190px, 30vh, 300px)' }}>{stage}</div>}
        {!phone && coach}

        {/* Problem header */}
        <div style={{
          padding:      '16px 20px',
          borderBottom: '1px solid #273148',
          background:   '#121828',
          flexShrink:   0,
        }}>
          {onBack && !phone && (
            <BackButton onClick={onBack} style={{ marginBottom: 10 }} />
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#eef1f8' }}>
              {problem?.title || 'Untitled Problem'}
            </h2>
            <span style={{
              background:   diffColor + '22',
              border:       `1px solid ${diffColor}44`,
              color:        diffColor,
              borderRadius: 20,
              padding:      '2px 10px',
              fontSize:     11,
              fontWeight:   700,
            }}>
              {problem?.difficulty || 'Medium'}
            </span>
          </div>

          {/* Tags */}
          {problem?.tags?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {problem.tags.map(tag => (
                <span key={tag} style={{
                  background:   '#273148',
                  borderRadius: 20,
                  padding:      '2px 8px',
                  fontSize:     10,
                  color:        '#a3acc2',
                }}>
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Problem body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
          {/* Description */}
          <p style={{ color: '#c9d1e2', fontSize: 14, lineHeight: 1.7, margin: '0 0 20px', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
            {problem?.description || 'No description provided.'}
          </p>

          {/* Requirements (frontend and system design rounds) */}
          {problem?.requirements?.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ color: '#a3acc2', fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Requirements</div>
              <ul style={{ margin: 0, padding: '0 0 0 18px', color: '#c9d1e2', fontSize: 14, lineHeight: 1.7 }}>
                {problem.requirements.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}

          {/* Examples */}
          {problem?.examples?.map((ex, i) => (
            <div key={i} style={{ marginBottom: 16 }}>
              <div style={{ color: '#a3acc2', fontSize: 11, fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                Example {i + 1}
              </div>
              <div style={{
                background:   '#121828',
                border:       '1px solid #273148',
                borderRadius: 10,
                padding:      '12px 14px',
                fontSize:     13,
                fontFamily:   'var(--font-mono)',
                overflowWrap: 'anywhere',
              }}>
                <div style={{ marginBottom: 4 }}>
                  <span style={{ color: '#a3acc2' }}>Input: </span>
                  <span style={{ color: '#c3e88d' }}>{ex.input}</span>
                </div>
                <div style={{ marginBottom: ex.explanation ? 4 : 0 }}>
                  <span style={{ color: '#a3acc2' }}>Output: </span>
                  <span style={{ color: '#89ddff' }}>{ex.output}</span>
                </div>
                {ex.explanation && (
                  <div style={{ color: '#a3acc2', marginTop: 6, fontSize: 12, lineHeight: 1.5 }}>
                    {ex.explanation}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Constraints */}
          {problem?.constraints?.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ color: '#a3acc2', fontSize: 11, fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                Constraints
              </div>
              <ul style={{ margin: 0, padding: '0 0 0 18px', color: '#a3acc2', fontSize: 13, lineHeight: 1.8 }}>
                {problem.constraints.map((c, i) => (
                  <li key={i} style={{ fontFamily: 'var(--font-mono)' }}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* ── Horizontal drag handle ── */}
      <div
        onMouseDown={() => { draggingH.current = true; }}
        style={{
          display:    phone ? 'none' : 'block',
          width:      '5px',
          flexShrink: 0,
          cursor:     'col-resize',
          background: '#273148',
          transition: 'background 0.2s',
          zIndex:     10,
        }}
        onMouseEnter={e => e.currentTarget.style.background = '#35c4e644'}
        onMouseLeave={e => e.currentTarget.style.background = '#273148'}
      />

      {/* ── Right panel: Editor + Output ── */}
      <div
        id="right-panel"
        // On a phone this box disappears, so the editor, the results and the buttons join the main column
        style={phone ? { display: 'contents' } : { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        {/* Toolbar */}
        <div style={{
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'space-between',
          padding:        phone ? '8px 10px calc(8px + env(safe-area-inset-bottom, 0px))' : '8px 16px',
          order:          phone ? 9 : 0, // phone: the buttons stay at the bottom, always in reach
          borderTop:      phone ? '1px solid #273148' : 'none',
          borderBottom:   phone ? 'none' : '1px solid #273148',
          background:     '#121828',
          flexShrink:     0,
          gap:            phone ? 8 : 10,
          flexWrap:       'wrap',
        }}>
          {/* Language selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: phone ? 1 : undefined, minWidth: 0 }}>
            <select
              aria-label="Language"
              value={langId}
              onChange={e => handleLangChange(e.target.value)}
              style={{
                background:   '#0b0f1a',
                border:       '1px solid #273148',
                borderRadius: 8,
                color:        '#eef1f8',
                fontSize:     phone ? 16 : 13, // below 16 an iPhone zooms in
                width:        phone ? '100%' : 'auto',
                minHeight:    phone ? 44 : 0,
                padding:      '6px 10px',
                cursor:       'pointer',
                outline:      'none',
              }}
            >
              {LANGUAGES.map(l => (
                <option key={l.id} value={l.id}>
                  {l.label}{sig && !DRIVER_LANGS.has(l.id) ? ' (stdin)' : ''}
                </option>
              ))}
            </select>
          </div>
          {phone && onAssist && (
            <button type="button" onClick={onAssist}
              style={{ minHeight: 44, padding: '0 14px', borderRadius: 8, border: '1px solid #f2c14e66', background: '#f2c14e22', color: '#fbbf24', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>
              {assistLabel}
            </button>
          )}
          <div
            style={{
              display: phone && onAssist ? 'none' : 'block',
              color: '#35c4e6',
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            {mockInterview && isSolved ? 'Solved' : attemptNumber ? `Attempt ${currentAttempt}` : `Attempt ${currentAttempt}/${MAX_ATTEMPTS}`}
          </div>
          {/* Actions */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', width: phone ? '100%' : 'auto' }} className={phone ? 'ce-phone-actions' : undefined}>
            <button
              onClick={handleRun}
              disabled={running || submitting}
              style={{
                background:   '#273148',
                border:       '1px solid #35c4e633',
                borderRadius: 8,
                color:        '#35c4e6',
                cursor:       running ? 'not-allowed' : 'pointer',
                fontSize:     13,
                fontWeight:   600,
                padding:      '7px 16px',
                opacity:      running || submitting ? 0.6 : 1,
                transition:   'all 0.2s',
              }}
            >
              {running ? '⏳ Running...' : '▶ Run'}
            </button>

            <button
              onClick={handleTest}
              disabled={running || submitting}
              style={{
                background:   '#273148',
                border:       '1px solid #a78bfa33',
                borderRadius: 8,
                color:        '#a78bfa',
                cursor:       running ? 'not-allowed' : 'pointer',
                fontSize:     13,
                fontWeight:   600,
                padding:      '7px 16px',
                opacity:      running || submitting ? 0.6 : 1,
                transition:   'all 0.2s',
              }}
            >
              Test
            </button>
            {!hideHints && !(phone && onAssist) && hints.length > 0 && (
              <button
                onClick={() => setShowHint(true)}
                style={{
                  background: '#f2c14e22',
                  border: '1px solid #f2c14e66',
                  borderRadius: 8,
                  color: '#fbbf24',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 700,
                  padding: '7px 16px',
                }}
              >
                Hints ({visibleHints.length}/2)
              </button>
            )}
            {!hideHints && !(phone && onAssist) && <button
              onClick={() => {
                if (solutionUnlocked) setShowSolution(true);
                else showToast(`Solution unlocks on Attempt #${attemptNumber ? 4 : 3}.`, 'warn');
              }}
              disabled={!solutionUnlocked}
              style={{
                background: solutionUnlocked ? '#a78bfa22' : '#273148',
                border: solutionUnlocked ? '1px solid #a78bfa66' : '1px solid #273148',
                borderRadius: 8,
                color: solutionUnlocked ? '#c084fc' : '#a3acc2',
                cursor: solutionUnlocked ? 'pointer' : 'not-allowed',
                fontSize: 13,
                fontWeight: 700,
                padding: '7px 16px',
              }}
            >
              Solution
            </button>}

            {onSubmit && (
              <button
                onClick={handleSubmit}
                disabled={running || submitting || !canSubmit}
                style={{
                  background:
                    submitting || !canSubmit
                      ? '#273148'
                      : 'linear-gradient(135deg,#3ddc97,#35c4e6)',
                  border: 'none',
                  borderRadius: 8,
                  color: '#fff',
                  cursor: running || submitting || !canSubmit ? 'not-allowed' : 'pointer',
                  fontSize: 13,
                  fontWeight: 700,
                  padding: '7px 20px',
                  opacity: running || submitting || !canSubmit ? 0.7 : 1,
                  transition: 'all 0.2s',
                  boxShadow: submitting || !canSubmit ? 'none' : '0 0 16px #3ddc9733',
                }}
              >
                {submitting ? '⏳ Submitting...' : (mockInterview ? (isSolved ? 'Submitted' : 'Submit') : `Submit A${currentAttempt}`)}
              </button>
            )}
          </div>
        </div>

        {/* Editor */}
        <div style={{ ...(phone ? { flex: 1, minHeight: 0 } : { height: `${splitV}%` }), display: shown('code') ? 'flex' : 'none', flexDirection: 'column', overflow: 'hidden' }}>
          <CodeEditorPane
            code={code}
            onChange={(v) => { setCode(v); onPlay?.('type'); }}
            language={langId}
          />

          {/* Custom input */}
          <div style={{
            borderTop:  '1px solid #273148',
            padding:    '8px 16px',
            flexShrink: 0,
            background: '#0b0f1a',
          }}>
            <div style={{ color: '#a3acc2', fontSize: 10, fontWeight: 700,
              textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
              {driven ? `Custom input (${inputHint(sig)})` : 'stdin (custom input)'}
            </div>
            <textarea
              value={stdin}
              onChange={e => setStdin(e.target.value)}
              rows={phone ? 1 : 2}
              aria-label="Custom input"
              placeholder={driven ? 'e.g. ' + defaultInputFor(problem) : 'Optional custom input...'}
              style={{
                width:        '100%',
                boxSizing:    'border-box',
                background:   '#121828',
                border:       '1px solid #273148',
                borderRadius: 6,
                color:        '#a3acc2',
                fontSize:     phone ? 16 : 12,
                fontFamily:   'var(--font-mono)',
                padding:      '6px 10px',
                outline:      'none',
                resize:       'none',
              }}
            />
          </div>
        </div>

        {/* Vertical drag handle */}
        <div
          onMouseDown={() => { draggingV.current = true; }}
          style={{
            display:    phone ? 'none' : 'block',
            height:     '5px',
            flexShrink: 0,
            cursor:     'row-resize',
            background: '#273148',
            transition: 'background 0.2s',
          }}
          onMouseEnter={e => e.currentTarget.style.background = '#35c4e644'}
          onMouseLeave={e => e.currentTarget.style.background = '#273148'}
        />

        {/* Output */}
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: shown('results') ? 'block' : 'none' }}>
          <OutputPanel
            busy={running || submitting}
            result={result}
            testResults={testResults}
            activeTab={activeOut}
            onTabChange={setActiveOut}
          />
        </div>
      </div>

      {showSolution && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.78)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}>
          <div style={{
            background: '#121828',
            border: '1px solid #a78bfa66',
            borderRadius: 18,
            padding: 24,
            maxWidth: 760,
            width: '100%',
            maxHeight: '85vh',
            overflow: 'auto',
            color: '#eef1f8',
            boxShadow: '0 0 40px #a78bfa33',
          }}>
            <button
              onClick={() => setShowSolution(false)}
              style={{
                float: 'right',
                background: 'transparent',
                border: 'none',
                color: '#a3acc2',
                fontSize: 24,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>

            <h2 style={{ color: '#c084fc', marginTop: 0 }}>
              {problem?.solution?.title || 'Solution Explanation'}
            </h2>

            <p style={{ color: '#ccc', lineHeight: 1.8 }}>
              {problem?.solution?.explanation ||
                problem?.solution?.idea ||
                'This problem tried to look scary, but relax. It is just a normal DSA pattern wearing a dramatic hoodie.'}
            </p>

            <h3 style={{ color: '#35c4e6' }}>Approach</h3>
            <ul style={{ lineHeight: 1.8 }}>
              {(problem?.solution?.approach || [
                'Understand the input and output.',
                'Identify the correct DSA pattern.',
                'Apply the logic step by step.',
                'Return the answer like a calm engineer, not like production is burning.',
              ]).map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>

            <h3 style={{ color: '#3ddc97' }}>Code</h3>
            <pre style={{
              background: '#0b0f1a',
              border: '1px solid #273148',
              borderRadius: 12,
              padding: 16,
              color: '#f8f8f2',
              overflow: 'auto',
              fontSize: 13,
              lineHeight: 1.6,
            }}>
              {problem?.solution?.code?.python3 ||
                problem?.solution?.code?.javascript ||
                problem?.solutionCode ||
                `def solution(nums):
    # The problem is pretending to be hard.
    # Apply the pattern and move on with confidence.
    return nums`}
            </pre>

            <h3 style={{ color: '#f2c14e' }}>Complexity</h3>
            <p style={{ lineHeight: 1.7 }}>
              Time: {problem?.solution?.complexity?.time || problem?.timeComplexity || 'O(n)'}<br />
              Space: {problem?.solution?.complexity?.space || problem?.spaceComplexity || 'O(n)'}
            </p>
          </div>
        </div>
      )}

      {!hideHints && showHint && (
        <div
          onClick={() => setShowHint(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.72)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: 90,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#121828',
              border: '1px solid #f2c14e88',
              borderRadius: 18,
              padding: 24,
              maxWidth: 700,
              width: '90%',
              color: '#fff',
              boxShadow: '0 0 40px #f2c14e44',
            }}
          >
            <button
              onClick={() => setShowHint(false)}
              style={{
                float: 'right',
                background: 'transparent',
                border: 'none',
                color: '#a3acc2',
                fontSize: 24,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>

            <h2 style={{ color: '#fbbf24', marginTop: 0 }}>
              Hints (Attempt {currentAttempt}{attemptNumber ? '' : '/3'})
            </h2>

            {visibleHints.length === 0 ? (
              <p style={{ color: '#a3acc2' }}>No hints available.</p>
            ) : (
              visibleHints.map((hint, index) => (
                <div
                  key={index}
                  style={{
                    background: '#1f2937',
                    border: '1px solid #f2c14e55',
                    borderRadius: 12,
                    padding: 14,
                    marginBottom: 12,
                    color: '#fde68a',
                    lineHeight: 1.7,
                  }}
                >
                  <strong>Hint {index + 1}</strong>
                  <p style={{ marginBottom: 0 }}>{hint}</p>
                </div>
              ))
            )}

            <button
              onClick={() => setShowHint(false)}
              style={{
                marginTop: 10,
                background: '#f2c14e22',
                border: '1px solid #f2c14e66',
                borderRadius: 10,
                color: '#fbbf24',
                padding: '9px 16px',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ── DSA Short (plays after a solved Odyssey problem) ── */}
      <AnimatePresence>
        {showShort && (
          <DSAShortPlayer
            problemId={problem.id}
            apiBase={API_BASE_URL}
            getToken={() => user?.getIdToken?.()}
            onClose={() => setShowShort(false)}
            onNext={() => {
              setShowShort(false);
              if (onBack && !attemptNumber) onBack(); // a mission shows its result screen next
            }}
          />
        )}
      </AnimatePresence>

      {/* ── Toast ── */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{   opacity: 0, y: 30 }}
            style={{
              position:     'fixed',
              bottom:       phone ? 130 : 24,
              left:         0,
              right:        0,
              margin:       '0 auto', // centred this way because the animation uses transform
              width:        'fit-content',
              maxWidth:     'calc(100vw - 24px)',
              zIndex:       999,
              background:   toast.type === 'success' ? '#3ddc9722'
                          : toast.type === 'error'   ? '#ff6b6b22'
                          :                            '#273148',
              border:       `1px solid ${
                            toast.type === 'success' ? '#3ddc9744'
                          : toast.type === 'error'   ? '#ff6b6b44'
                          :                            '#ffffff22'}`,
              borderRadius: 30,
              padding:      '10px 24px',
              color:        toast.type === 'success' ? '#3ddc97'
                          : toast.type === 'error'   ? '#ff6b6b'
                          :                            '#eef1f8',
              fontSize:     13,
              fontWeight:   600,
              boxShadow:    '0 4px 20px #00000066',
              whiteSpace:   'nowrap',
            }}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
