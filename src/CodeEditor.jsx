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
import { calmMotion } from './components/GameFeel';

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

// onEach hears about every test as soon as it is done, so a mission can show it as a hit or a block.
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

// ── Mission battle ────────────────────────────────────────────────────────────
// Missions only. The player fights the mission's villain (problem.missionBriefing.villain) while coding:
//   typing fires at the villain and builds the music, every passed test is a hit, short questions
//   give free hits, and Submit is the final blow. In quiet moments the villain attacks: any key blocks it.
// The villain never ends a mission and changes no XP. It can be muted or made small.
const NEW_FIGHT = { n: 0, type: 'start', pips: null, combo: 0, best: 0, prev: 0, ran: false, ko: false, fail: null };
const FREE_HIT = 8; // % of the villain's health for each right answer
const readPref = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; } };
const savePref = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window */ } };
const pickOne = (list, not) => { const rest = list.filter(x => x !== not); return rest[Math.floor(Math.random() * rest.length)] || list[0]; };
const hashName = (text) => [...String(text)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export const villainOf = (problem) => problem?.missionBriefing?.villain || 'The Bug';

const VILLAIN_COLORS = ['#ff6b6b', '#a78bfa', '#f97316', '#ff4fd8', '#22c55e'];
const VILLAIN_BODIES = [
  'M50 8 L60 22 L78 14 L78 33 L94 42 L82 56 L92 74 L74 76 L66 92 L50 82 L34 92 L26 76 L8 74 L18 56 L6 42 L22 33 L22 14 L40 22 Z',
  'M14 88 V46 Q14 10 50 10 Q86 10 86 46 V88 L74 78 L62 90 L50 78 L38 90 L26 78 Z',
  'M18 30 L10 8 L34 22 H66 L90 8 L82 30 V78 Q82 90 70 90 H30 Q18 90 18 78 Z',
];
const MOUTHS = {
  calm: 'M38 68 Q50 72 62 68', smug: 'M38 67 Q54 77 64 63', hurt: 'M38 71 L44 66 L50 71 L56 66 L62 71',
  shock: 'M45 69 a5 6 0 1 0 10 0 a5 6 0 1 0 -10 0', angry: 'M38 73 Q50 63 62 73', ko: 'M40 72 Q50 66 60 72',
};

// The villain, drawn from its name, so the same villain always looks the same.
export function Villain({ name, size = 64, mood = 'calm' }) {
  const h = hashName(name);
  const color = VILLAIN_COLORS[h % VILLAIN_COLORS.length];
  const closed = mood === 'ko' || mood === 'hurt';
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flexShrink: 0, display: 'block', filter: `drop-shadow(0 0 10px ${color}66)`, opacity: mood === 'ko' ? 0.6 : 1 }}>
      <path d={VILLAIN_BODIES[(h >> 4) % VILLAIN_BODIES.length]} fill={color} stroke="#0b0f1a" strokeWidth="3" strokeLinejoin="round" />
      {[38, 62].map((x, i) => (closed ? (
        <path key={x} stroke="#0b0f1a" strokeWidth="4" strokeLinecap="round" fill="none"
          d={mood === 'ko' ? `M${x - 6} 42 L${x + 6} 54 M${x + 6} 42 L${x - 6} 54` : i ? `M${x + 6} 42 L${x - 5} 48 L${x + 6} 54` : `M${x - 6} 42 L${x + 5} 48 L${x - 6} 54`} />
      ) : (
        <g key={x}>
          <circle cx={x} cy="48" r={mood === 'shock' ? 11 : 9} fill="#fff" />
          <circle cx={x + (mood === 'smug' ? 2 : 0)} cy="49" r={mood === 'shock' ? 2.5 : 4.5} fill="#0b0f1a" />
          {mood === 'smug' && <path d={`M${x - 10} 45 H${x + 10} V36 H${x - 10} Z`} fill={color} />}
          {mood === 'angry' && <path d={i ? `M${x - 10} 41 L${x + 9} 33` : `M${x + 10} 41 L${x - 9} 33`} stroke="#0b0f1a" strokeWidth="5" strokeLinecap="round" />}
        </g>
      )))}
      <path d={MOUTHS[mood] || MOUTHS.calm} fill={mood === 'shock' ? '#0b0f1a' : 'none'} stroke="#0b0f1a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const TAUNTS = {
  start: ['New here? I have crashed better engineers than you.', 'Nice keyboard. Do you know how to use it?', 'Take your time. I am breaking things anyway.'],
  typing: ['Oh. You actually started.', 'Typing already? Did you read the question?'],
  flow: ['Slow down. I can\'t keep up.', 'Why are you so fast today?', 'Who gave you coffee?'],
  attack: ['Come on then. Hit me.', 'This will not hurt. Probably.'],
  ran: ['It runs. That does not mean it works.', 'No error? I must be getting old.'],
  crash: ['I did not even touch it.', 'You broke it for me. Thank you.'],
  hit: ['Ow!', 'Hey!', 'That one hurt.', 'Lucky shot.', 'Not the face!'],
  miss: ['Blocked!', 'Missed me.', 'Not today.'],
  none: ['Zero hits. I am not even tired.', 'I felt a small breeze. Was that you?'],
  better: ['You got better. I don\'t like it.', 'Wait. That worked?'],
  same: ['Same result. I like consistency.', 'Again? I can do this all day.'],
  worse: ['You had more hits before. I will not tell anyone.', 'Going backwards? Bold.'],
  close: ['One test left. Please don\'t.', 'Let\'s talk about this. One test is nothing.'],
  all: ['Wait. Don\'t press Submit.', 'Every test? No. Nobody presses Submit.'],
  ko: ['Fine. You win.', 'Tell my bugs I loved them.'],
  blocked: ['Hey! No fair.', 'You were awake?', 'Fast hands. I hate that.'],
  struck: ['Got you! Were you asleep?', 'Ha! Right in the keyboard.', 'You can block, you know.'],
  incoming: ['Catch this!', 'Too quiet. Take this!', 'Think faster!'],
  down: ['Not me this time. The code runner is not answering.'],
  right: ['How did you know that?', 'Stop reading my mind.'],
  wrong: ['Ha! Read it once more.', 'I love that answer. It is wrong.'],
};
// Shown after a quiet minute. Useful first, funny second.
const NUDGES = [
  'Quiet in here. Try the smallest input by hand first.',
  'Say your idea in one sentence. Then code only that sentence.',
  'Which line are you least sure about? Print it and press Run.',
  'What must you remember while you read the input once?',
  'Ugly code that works still hurts me. Write that first.',
  'What should happen with an empty or tiny input? Please don\'t check.',
];

let battleAudio = null;
function battleSound(kind, combo = 0) {
  if (readPref('evo-battle-sound', 'on') === 'off') return;
  try {
    battleAudio = battleAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (battleAudio.state === 'suspended') battleAudio.resume();
    const note = (freq, at, len, type, gain, to) => {
      const t = battleAudio.currentTime + at, osc = battleAudio.createOscillator(), vol = battleAudio.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, t + len);
      vol.gain.setValueAtTime(gain, t); vol.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(vol); vol.connect(battleAudio.destination); osc.start(t); osc.stop(t + len);
    };
    const up = 2 ** (Math.min(Number(combo) || 0, 8) / 12); // each hit in a row sounds a little higher
    if (kind === 'hit') { note(170 * up, 0, 0.14, 'square', 0.05, 70); note(520 * up, 0.03, 0.16, 'triangle', 0.08); }
    else if (kind === 'miss') note(150, 0, 0.18, 'sawtooth', 0.03, 90);
    else if (kind === 'line') note(660, 0, 0.09, 'triangle', 0.035, 990);
    else if (kind === 'warn') { note(220, 0, 0.16, 'square', 0.03); note(220, 0.24, 0.16, 'square', 0.03); }
    else if (kind === 'block') { note(900, 0, 0.12, 'square', 0.04, 1500); note(1500, 0.05, 0.25, 'triangle', 0.06); }
    else if (kind === 'struck') note(240, 0, 0.3, 'sawtooth', 0.045, 50);
    else if (kind === 'beat') { // soft music that grows with the typing: bass, then drums, then a tune
      const { step, flow } = combo, bass = [110, 110, 130.8, 98][Math.floor(step / 8) % 4];
      if (step % 2 === 0) note(bass, 0, 0.2, 'triangle', 0.045);
      if (flow >= 45 && step % 4 === 0) note(130, 0, 0.12, 'sine', 0.09, 45);
      if (flow >= 45 && step % 4 === 2) note(5200, 0, 0.03, 'square', 0.006);
      if (flow >= 90) note([440, 523.3, 659.3, 784, 659.3, 523.3, 587.3, 392][step % 8], 0, 0.14, 'triangle', 0.028);
    }
    else if (kind === 'ko') [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.11, 0.35, 'triangle', 0.09));
  } catch (e) { /* no sound on this device */ }
}

// Free hit 1: work out a small case by hand. The answer comes from the mission's own tests.
function caseQuestion(problem) {
  const shown = new Set((problem?.examples || []).map(ex => String(ex.input).replace(/\s/g, '')));
  const tests = (problem?.testCases || []).filter(t => t?.input != null && t.expected != null && String(t.expected).length <= 40);
  const pick = tests
    .filter(t => String(t.input).length <= 64 && !/\d{4}/.test(t.input) && !shown.has(String(t.input).replace(/\s/g, '')))
    .sort((a, b) => Math.abs(String(a.input).length - 36) - Math.abs(String(b.input).length - 36))[0];
  if (!pick) return null;
  const answer = String(pick.expected);
  const options = [answer];
  const add = (v) => { if (options.length < 3 && v !== '' && !options.some(o => sameOutput(o, v))) options.push(v); };
  tests.forEach(t => add(String(t.expected)));
  if (/^-?\d+$/.test(answer)) { add(String(Number(answer) + 1)); add(String(Number(answer) + 2)); }
  if (/^(true|false)$/i.test(answer)) add(/^true$/i.test(answer) ? 'false' : 'true');
  if (options.length < 2) return null;
  options.sort((a, b) => hashName(a + pick.input) - hashName(b + pick.input));
  return { id: 'case', title: 'What should your code return here?', code: String(pick.input), options, answer, why: `The answer is ${answer}. Now you know what your code must do.` };
}

// Free hit 2: read the limits, like in a real interview. Skipped when the answer is not clear cut.
function speedQuestion(problem) {
  const limit = (problem?.constraints || []).map(c => String(c).match(/\.length\s*<=\s*(?:(\d+)\s*\*\s*)?(?:10\^(\d+)|(\d+))\b(?!\s*\*)/)).find(Boolean);
  if (!limit || problem.tags?.includes('Design')) return null;
  const n = Number(limit[1] || 1) * (limit[2] ? 10 ** Number(limit[2]) : Number(limit[3]));
  const slow = n >= 100000;
  if (!slow && (n > 3000 || n < 100)) return null;
  const steps = n * n >= 1e9 ? `${Math.round(n * n / 1e9)} billion` : n * n >= 1e6 ? `${Math.round(n * n / 1e6)} million` : (n * n).toLocaleString('en-US');
  return {
    id: 'speed', title: `The input can have ${n.toLocaleString('en-US')} items. Is comparing every item with every other item fast enough?`,
    options: ['Yes, fast enough', 'No, too slow'], answer: slow ? 'No, too slow' : 'Yes, fast enough',
    why: slow ? `That is about ${steps} steps. You need a faster idea.` : `That is about ${steps} steps, which a computer does quickly.`,
  };
}

// The player, in the colours of the avatar saved on the Profile page.
function savedLook(uid) {
  try { return JSON.parse(localStorage.getItem(`evoprofile:${uid || 'anon'}`) || '{}') || {}; } catch (e) { return {}; }
}
function Hero({ look, size, shield }) {
  const { skin = '#f0b894', hairColor = '#2b1d14', topColor = '#35c4e6' } = look;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <ellipse cx="50" cy="95" rx="34" ry="5" fill="#35c4e6" opacity=".28" />
      <path d="M20 88 Q20 56 50 56 Q80 56 80 88 Z" fill={topColor} stroke="#0b0f1a" strokeWidth="3" />
      <circle cx="50" cy="38" r="20" fill={skin} stroke="#0b0f1a" strokeWidth="3" />
      <path d="M29 38 Q28 14 52 15 Q74 16 71 36 Q62 24 50 26 Q38 26 29 38 Z" fill={hairColor} />
      <path d="M29 40 Q29 12 50 12 Q71 12 71 40" fill="none" stroke="#c9d1e2" strokeWidth="4" />
      <rect x="25" y="34" width="8" height="14" rx="4" fill="#c9d1e2" /><rect x="67" y="34" width="8" height="14" rx="4" fill="#c9d1e2" />
      <circle cx="47" cy="40" r="2.6" fill="#0b0f1a" /><circle cx="60" cy="40" r="2.6" fill="#0b0f1a" />
      <path d="M48 49 Q55 53 61 48" fill="none" stroke="#0b0f1a" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M44 72 H88 L82 92 H40 Z" fill="#273148" stroke="#0b0f1a" strokeWidth="3" strokeLinejoin="round" /><circle cx="63" cy="82" r="3" fill="#35c4e6" />
      {shield && <circle cx="54" cy="54" r="50" fill="#35c4e622" stroke="#35c4e6" strokeWidth="3" />}
    </svg>
  );
}

// The arena behind both fighters. fire(kind) is called for every key, line, hit, block and attack.
function Arena({ stageRef, color }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current, g = canvas.getContext('2d');
    const still = calmMotion();
    let shots = [], bits = [], w = 0, h = 0, raf = 0, last = 0, shake = 0;
    const size = () => {
      const r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height; canvas.width = w * d; canvas.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    };
    const hero = () => ({ x: w * 0.2, y: h * 0.66 }), foe = () => ({ x: w * 0.8, y: h * 0.56 });
    const burst = (at, n, c, speed) => {
      for (let i = 0; i < n && bits.length < 260; i += 1) { const a = Math.random() * 6.283, v = speed * (0.3 + Math.random()); bits.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 1, c, r: 1.5 + Math.random() * 3 }); }
    };
    const LOOK = { key: ['#7be3ff', 2.6, 3], line: ['#c9a7ff', 5, 10], hit: ['#f2c14e', 9, 46], miss: ['#8b96b3', 6, 8], struck: ['#ff6b6b', 9, 34], block: ['#ff6b6b', 9, 26] };
    const draw = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      g.clearRect(0, 0, w, h);
      shots = shots.filter(s => {
        s.t += dt * (s.kind === 'key' ? 3.4 : 2.5);
        const k = Math.min(1, s.t), x = s.a.x + (s.b.x - s.a.x) * k, y = s.a.y + (s.b.y - s.a.y) * k - Math.sin(k * 3.14) * s.arc;
        const [c, r] = LOOK[s.kind];
        g.globalAlpha = 0.35; g.strokeStyle = c; g.lineWidth = r; g.lineCap = 'round';
        const j = Math.max(0, k - 0.12); g.beginPath(); g.moveTo(s.a.x + (s.b.x - s.a.x) * j, s.a.y + (s.b.y - s.a.y) * j - Math.sin(j * 3.14) * s.arc); g.lineTo(x, y); g.stroke();
        g.globalAlpha = 1; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
        if (s.t < 1) return true;
        burst(s.b, LOOK[s.kind][2], s.kind === 'block' ? '#35c4e6' : c, s.kind === 'key' ? 60 : 190);
        if (s.kind === 'hit' || s.kind === 'struck') shake = 7;
        return false;
      });
      bits = bits.filter(b => {
        b.life -= dt * 1.5; b.vy += 320 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        g.globalAlpha = Math.max(0, b.life); g.fillStyle = b.c; g.fillRect(b.x, b.y, b.r, b.r);
        return b.life > 0;
      });
      g.globalAlpha = 1;
      shake = Math.max(0, shake - dt * 26);
      canvas.parentElement.style.transform = shake > 0.2 ? `translate(${(Math.random() - 0.5) * shake}px,${(Math.random() - 0.5) * shake}px)` : '';
      raf = shots.length || bits.length || shake > 0.2 ? requestAnimationFrame(draw) : 0; // rests when nothing moves
    };
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(draw); } };
    stageRef.current = (kind) => {
      if (still) return;
      if (!w) size();
      if (kind === 'ko') { [0, 160, 340].forEach(ms => setTimeout(() => { if (!w) return; burst(foe(), 70, ms === 160 ? '#f2c14e' : color, 260); shake = 9; wake(); }, ms)); return; }
      if (kind === 'key' && shots.length > 12) return;
      const back = kind === 'struck' || kind === 'block';
      shots.push({ kind, t: 0, a: back ? foe() : hero(), b: back ? hero() : foe(), arc: kind === 'key' ? Math.random() * 40 - 8 : 26 });
      wake();
    };
    size();
    const watch = new ResizeObserver(size); watch.observe(canvas);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); w = 0; stageRef.current = null; };
  }, [stageRef, color]);
  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 3 }} />;
}

// City lights behind the fight. The same mission always gets the same skyline.
function Skyline({ seed }) {
  const h = hashName(seed);
  return (
    <svg viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {Array.from({ length: 13 }, (_, i) => {
        const tall = 38 + ((h >> (i % 14)) * (i + 3)) % 70, x = i * 32 - 8;
        return (
          <g key={i}>
            <rect x={x} y={146 - tall} width="28" height={tall} fill={i % 2 ? '#1b2140' : '#161b34'} />
            {Array.from({ length: Math.floor(tall / 13) * 2 }, (__, j) => ((h + i * 7 + j * 5) % 3 ? <rect key={j} x={x + 6 + (j % 2) * 10} y={153 - tall + Math.floor(j / 2) * 13} width="5" height="5" fill={(i + j) % 5 ? '#35c4e6' : '#f2c14e'} opacity=".35" /> : null))}
          </g>
        );
      })}
      <rect y="145" width="400" height="15" fill="#0b0f1a" /><rect y="145" width="400" height="1.5" fill="#35c4e6" opacity=".5" />
    </svg>
  );
}

function BattleBar({ problem, fight, code, phone, firstStrike, onShowTests, uid, statsRef, compact }) {
  const name = villainOf(problem);
  const calm = calmMotion();
  const total = problem?.testCases?.length || 0;
  const questions = useMemo(() => [caseQuestion(problem), speedQuestion(problem)].filter(Boolean), [problem]);
  const [say, setSay]       = useState(() => pickOne(TAUNTS.start));
  const [mood, setMood]     = useState('smug');
  const [sound, setSound]   = useState(() => readPref('evo-battle-sound', 'on') !== 'off');
  const [small, setSmall]   = useState(() => readPref('evo-battle-small', 'off') === 'on');
  const [answers, setAnswers] = useState({}); // question id -> the option picked, or 'skipped'
  const [open, setOpen]     = useState(false);
  const [flow, setFlow]     = useState(0); // 0 to 100, fills while typing
  const [pop, setPop]       = useState(null); // the damage word that flies off the villain
  const [incoming, setIncoming] = useState(false); // the villain is about to attack
  const [shield, setShield] = useState(false);
  const [look]              = useState(() => savedLook(uid));
  const stageRef = useRef(null); // stageRef.current(kind) draws a shot in the arena
  const fire = (kind) => stageRef.current?.(kind);
  const flowRef = useRef(0);
  const crit = useRef(false); // started the tests while on fire
  const lines = useRef(code.split('\n').length);
  const color = VILLAIN_COLORS[hashName(name) % VILLAIN_COLORS.length];
  const lastMove = useRef(Date.now());
  const firstCode = useRef(code);
  const typed = useRef(false);
  const hot = useRef(false);
  const calmTimer = useRef(null);

  const right = questions.filter(q => answers[q.id] === q.answer).length + (firstStrike ? 1 : 0);
  const armour = 100 - right * FREE_HIT;
  const hp = fight.ko ? 0 : Math.round(armour * (1 - 0.9 * (total ? fight.best / total : 0)));
  // The second question waits until the player has started, so there is something new in the middle.
  const question = questions.find((q, i) => !answers[q.id] && (i === 0 || fight.ran || fight.pips || typed.current));
  const lastAnswered = [...questions].reverse().find(q => answers[q.id] && answers[q.id] !== 'skipped');
  const [showWhy, setShowWhy] = useState(false);

  const react = (list, nextMood, hold = 2600) => {
    setSay(prev => pickOne(list, prev));
    setMood(nextMood);
    clearTimeout(calmTimer.current);
    if (hold) calmTimer.current = setTimeout(() => setMood('calm'), hold);
  };
  useEffect(() => () => clearTimeout(calmTimer.current), []);
  useEffect(() => { statsRef.current = { startedAt: Date.now(), blocks: 0, combo: 0 }; }, [statsRef]);
  flowRef.current = flow;

  // ── What just happened in the fight ──
  useEffect(() => {
    lastMove.current = Date.now();
    if (fight.type === 'attack') crit.current = flowRef.current >= 90;
    if (fight.type === 'attack') react(TAUNTS.attack, 'smug', 0);
    if (fight.type === 'hit')  { react(TAUNTS.hit, 'hurt'); battleSound('hit', fight.combo); fire('hit'); statsRef.current.combo = Math.max(statsRef.current.combo, fight.combo); setPop({ id: fight.n, text: `${crit.current ? 'CRITICAL' : 'HIT'}${fight.combo > 1 ? ` x${fight.combo}` : ''}`, good: true }); }
    if (fight.type === 'miss') { react(TAUNTS.miss, 'smug'); battleSound('miss'); fire('miss'); setPop({ id: fight.n, text: 'BLOCKED', good: false }); }
    if (fight.type === 'ran')   react(TAUNTS.ran, 'angry');
    if (fight.type === 'crash') react(TAUNTS.crash, 'smug');
    if (fight.type === 'down')  react(TAUNTS.down, 'calm');
    if (fight.type === 'ko')   { react(TAUNTS.ko, 'ko', 0); battleSound('ko'); fire('ko'); setPop({ id: fight.n, text: 'K.O.', good: true }); }
    if (fight.type === 'tested') {
      const hits = fight.pips.filter(p => p === 'hit').length;
      if (hits === total) react(TAUNTS.all, 'shock', 0);
      else if (hits === total - 1 && hits > 0) react(TAUNTS.close, 'shock', 0);
      else if (hits === 0) react(TAUNTS.none, 'smug', 0);
      else if (hits > fight.prev) react(TAUNTS.better, 'angry', 0);
      else react(hits < fight.prev ? TAUNTS.worse : TAUNTS.same, 'smug', 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fight.n]);

  // ── Typing fills the flow meter ──
  useEffect(() => {
    if (code === firstCode.current) return;
    firstCode.current = code;
    lastMove.current = Date.now();
    missed.current = 0;
    if (!typed.current) { typed.current = true; react(TAUNTS.typing, 'angry'); }
    const now = code.split('\n').length;
    if (now === lines.current + 1) { fire('line'); battleSound('line'); } else fire('key');
    lines.current = now;
    setFlow(f => Math.min(100, f + 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  useEffect(() => {
    if (flow >= 90 && !hot.current) { hot.current = true; react(TAUNTS.flow, 'shock'); }
    if (flow < 40) hot.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow]);
  useEffect(() => {
    const id = setInterval(() => {
      if (document.hidden) return;
      const quiet = Date.now() - lastMove.current;
      if (quiet > 5000) setFlow(f => Math.max(0, f - 4));
      if (quiet > 70000 && !fight.ko) { lastMove.current = Date.now(); react(NUDGES, 'calm', 0); }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fight.ko]);

  // ── Music while typing ──
  useEffect(() => {
    let step = 0;
    const id = setInterval(() => {
      if (flowRef.current < 6 || document.hidden) { step = 0; return; }
      battleSound('beat', { step, flow: flowRef.current }); step += 1;
    }, 210);
    return () => clearInterval(id);
  }, []);

  // ── Quiet for a while? The villain attacks, and any key or tap blocks it. Missing costs nothing. ──
  const busyNow = small || fight.ko || open || fight.type === 'attack' || fight.type === 'hit' || fight.type === 'miss';
  const missed = useRef(0);
  useEffect(() => {
    if (busyNow || incoming) return undefined;
    let since = Date.now();
    const id = setInterval(() => {
      if (document.hidden) { since = Date.now(); return; }
      const quiet = Date.now() - Math.max(since, lastMove.current);
      if (quiet > 28000 && missed.current < 2) { setIncoming(true); react(TAUNTS.incoming, 'angry', 0); battleSound('warn'); }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busyNow, incoming]);
  const resolve = (blocked) => {
    setIncoming(false);
    missed.current = blocked ? 0 : missed.current + 1; // two in a row: the player is away, so stop
    if (blocked) { statsRef.current.blocks += 1; lastMove.current = Date.now(); setShield(true); setTimeout(() => setShield(false), 700); }
    fire(blocked ? 'block' : 'struck');
    battleSound(blocked ? 'block' : 'struck');
    react(blocked ? TAUNTS.blocked : TAUNTS.struck, blocked ? 'shock' : 'smug');
    setPop({ id: `b-${Date.now()}`, text: blocked ? 'NICE BLOCK' : 'OOF', good: blocked, hero: true });
  };
  useEffect(() => {
    if (!incoming) return undefined;
    const late = setTimeout(() => resolve(false), 4000);
    const onKey = () => resolve(true);
    window.addEventListener('keydown', onKey, true);
    return () => { clearTimeout(late); window.removeEventListener('keydown', onKey, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);
  // Back to the problem or a new run: the attack is called off
  useEffect(() => { if (busyNow) setIncoming(false); }, [busyNow]);

  const answer = (option) => {
    const ok = option === question.answer;
    setAnswers(a => ({ ...a, [question.id]: option }));
    lastMove.current = Date.now();
    if (option === 'skipped') { setOpen(false); return; }
    setShowWhy(true);
    react(ok ? TAUNTS.right : TAUNTS.wrong, ok ? 'hurt' : 'smug');
    battleSound(ok ? 'hit' : 'miss'); fire(ok ? 'hit' : 'miss');
    setPop({ id: `q-${question.id}`, text: ok ? 'FREE HIT' : 'BLOCKED', good: ok });
  };

  const left = total - fight.best;
  const goal = fight.ko ? 'You won this fight'
    : total > 0 && left === 0 ? 'Press Submit for the final hit'
      : fight.best > 0 ? `${left} more ${left === 1 ? 'test' : 'tests'} to pass`
        : fight.ran || fight.pips ? 'Press Test to land your first hit'
          : typed.current ? 'Press Run to see if it works' : 'Write your first line';
  const flowName = flow >= 90 ? 'On fire' : flow >= 45 ? 'In the zone' : flow > 0 ? 'Warming up' : '';
  const card = open && !small && !compact && !fight.ko && (showWhy ? lastAnswered : question);
  const iconBtn = { minWidth: phone ? 44 : 30, minHeight: phone ? 44 : 30, background: '#0b0f1acc', border: '1px solid #33405e', borderRadius: 8, color: '#dfe5f3', cursor: 'pointer', fontSize: 14, fontFamily: 'inherit', padding: 0 };

  return (
    <section aria-label={`Battle with ${name}`} style={{ flexShrink: 0, background: '#121828', borderBottom: '1px solid #273148', overflow: 'hidden' }}>
      <div onPointerDown={incoming ? () => resolve(true) : undefined}
        style={{ position: 'relative', height: small ? 46 : compact ? 112 : phone ? 136 : 204, overflow: 'hidden', background: incoming ? 'linear-gradient(180deg,#4a1426,#1a1430)' : flow >= 90 ? 'linear-gradient(180deg,#3d1d12,#1a1430)' : 'linear-gradient(180deg,#231a45,#141a33)', transition: 'background .4s', cursor: incoming ? 'pointer' : 'default' }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          {!small && <Skyline seed={problem?.id || name} />}
          {!small && !compact && (
            <motion.div animate={calm ? {} : flow > 0 ? { y: [0, -3, 0] } : { y: 0 }} transition={{ duration: 0.45, repeat: flow > 0 ? Infinity : 0 }}
              style={{ position: 'absolute', left: '20%', bottom: phone ? 6 : 12, marginLeft: phone ? -31 : -43, zIndex: 2 }}>
              <Hero look={look} size={phone ? 62 : 86} shield={shield} />
            </motion.div>
          )}
          {!small && (
            <div style={{ position: 'absolute', left: '80%', bottom: phone ? 10 : 16, marginLeft: phone ? -36 : -53, zIndex: 2 }}>
              <motion.div key={fight.n} animate={calm ? {} : fight.type === 'hit' || fight.type === 'ko' ? { x: [0, 14, -9, 5, 0], rotate: [0, 10, -7, 0] } : { x: 0 }} transition={{ duration: 0.4, delay: 0.3 }}>
                <motion.div animate={calm || fight.ko ? { y: 0, scale: 1 } : incoming ? { scale: [1, 1.16, 1] } : { y: [0, -6, 0], scale: 1 }} transition={{ duration: incoming ? 0.4 : 2.4, repeat: Infinity }}>
                  <Villain name={name} size={compact ? 54 : phone ? 72 : 106} mood={incoming ? 'angry' : mood} />
                </motion.div>
              </motion.div>
            </div>
          )}
          {!small && !calm && <Arena stageRef={stageRef} color={color} />}
          {pop && !small && (
            <motion.div key={`pop-${pop.id}`} aria-hidden="true" initial={{ opacity: 1, y: 8, scale: 0.6 }} animate={{ opacity: [1, 1, 0], y: calm ? 8 : -14, scale: calm ? 1 : 1.2 }} transition={{ duration: 1.4 }}
              style={{ position: 'absolute', [pop.hero ? 'left' : 'right']: '6%', top: phone ? 34 : 48, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 5, fontSize: phone ? 17 : 23, fontWeight: 900, color: pop.good ? '#f2c14e' : '#ffb4b4', textShadow: '0 2px 0 #0b0f1a, 0 0 10px #0b0f1a' }}>
              {pop.text}
            </motion.div>
          )}
        </div>

        {/* Name, health and buttons */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, padding: phone ? '6px 10px' : '8px 14px', display: 'flex', alignItems: 'center', gap: 10, zIndex: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5 }}>
              <strong style={{ color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</strong>
              <span style={{ color: '#dfe5f3', whiteSpace: 'nowrap' }}>{hp}% left</span>
            </div>
            <div role="progressbar" aria-label={`${name} health`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hp} style={{ height: 9, borderRadius: 9, background: '#0b0f1a', overflow: 'hidden', marginTop: 3 }}>
              <motion.div animate={{ width: `${hp}%` }} transition={{ duration: calm ? 0 : 0.45, delay: calm ? 0 : 0.3 }} style={{ height: '100%', borderRadius: 9, background: hp > 50 ? '#ff6b6b' : hp > 20 ? '#f97316' : '#f2c14e' }} />
            </div>
          </div>
          <button type="button" style={iconBtn} aria-label={sound ? 'Turn battle sound off' : 'Turn battle sound on'} title={sound ? 'Sound on' : 'Sound off'}
            onClick={() => { savePref('evo-battle-sound', sound ? 'off' : 'on'); setSound(!sound); }}>{sound ? '🔊' : '🔇'}</button>
          <button type="button" style={iconBtn} aria-label={small ? 'Show the whole battle' : 'Make the battle small'} title={small ? 'Show' : 'Make small'}
            onClick={() => { savePref('evo-battle-small', small ? 'off' : 'on'); setSmall(!small); }}>{small ? '▾' : '▴'}</button>
        </div>

        {/* What the villain says, or the warning */}
        {!small && (
          <div style={{ position: 'absolute', left: compact ? '4%' : '33%', right: compact ? '34%' : '33%', top: phone ? 54 : 56, zIndex: 4, display: 'flex', justifyContent: 'center' }}>
            {incoming ? (
              <button type="button" onClick={() => resolve(true)}
                style={{ minHeight: 44, padding: '6px 10px', borderRadius: 12, border: '2px solid #fff', background: '#e11d48', color: '#fff', fontSize: phone ? 13 : 15, lineHeight: 1.2, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer', boxShadow: '0 0 24px #e11d48' }}>
                {phone ? 'TAP TO BLOCK' : 'BLOCK IT! Press any key'}
              </button>
            ) : (
              <div aria-live="polite" style={{ background: '#fff', color: '#0b0f1a', borderRadius: 12, padding: phone ? '5px 8px' : '7px 11px', fontSize: phone && !compact ? 12 : 13, lineHeight: 1.3, fontWeight: 700, textAlign: 'center', boxShadow: '0 4px 14px #0006' }}>{say}</div>
            )}
          </div>
        )}
      </div>

      {!small && !compact && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px 12px', flexWrap: 'wrap', padding: phone ? '7px 10px' : '8px 14px', fontSize: 12.5 }}>
          <span style={{ color: '#f2c14e', fontWeight: 700 }}>🎯 {goal}</span>
          {fight.pips && (
            <span role="img" aria-label={`${fight.pips.filter(p => p === 'hit').length} of ${fight.pips.length} tests passed`} style={{ display: 'inline-flex', gap: 4 }}>
              {fight.pips.map((p, i) => (
                <motion.span key={`${i}-${p}`} initial={calm ? false : { scale: p === 'wait' ? 1 : 1.7 }} animate={{ scale: 1 }}
                  style={{ width: 20, height: 20, borderRadius: 6, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 900, color: p === 'wait' ? '#a3acc2' : '#0b0f1a', background: p === 'hit' ? '#3ddc97' : p === 'miss' ? '#ff6b6b' : '#273148' }}>
                  {p === 'hit' ? '✓' : p === 'miss' ? '✕' : i + 1}
                </motion.span>
              ))}
            </span>
          )}
          {flowName && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: flow >= 90 ? '#f97316' : '#35c4e6', fontWeight: 700 }}>
              {flow >= 90 ? '🔥' : '⚡'} {flowName}
              <span aria-hidden="true" style={{ width: 54, height: 5, borderRadius: 5, background: '#0b0f1a', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${flow}%`, background: 'currentColor', transition: 'width .3s' }} /></span>
            </span>
          )}
          {question && !card && !fight.ko && (
            <button type="button" onClick={() => { setShowWhy(false); setOpen(true); }}
              style={{ minHeight: phone ? 44 : 28, padding: '0 12px', borderRadius: 20, border: '1px solid #f2c14e88', background: '#f2c14e22', color: '#fbbf24', fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>
              ⚔ Free hit: 1 question
            </button>
          )}
          {fight.fail && fight.type === 'tested' && (
            <button type="button" onClick={onShowTests}
              style={{ minHeight: phone ? 44 : 28, padding: '0 12px', borderRadius: 20, border: '1px solid #ff6b6b66', background: '#ff6b6b1a', color: '#ffa3a3', fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {fight.fail}
            </button>
          )}
        </div>
      )}

      {card && (
        <div style={{ margin: phone ? '0 10px 8px' : '0 14px 10px', background: '#0b0f1a', border: '1px solid #f2c14e44', borderRadius: 12, padding: '10px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#eef1f8', lineHeight: 1.4 }}>⚔ {card.title}</div>
            {!showWhy && <button type="button" onClick={() => answer('skipped')} style={{ background: 'none', border: 0, color: '#a3acc2', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit', textDecoration: 'underline', minHeight: phone ? 44 : 0, padding: 0 }}>Skip</button>}
          </div>
          {card.code && <pre style={{ margin: '6px 0 0', fontSize: 13, color: '#c3e88d', fontFamily: 'var(--font-mono)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{card.code}</pre>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {card.options.map(o => {
              const good = showWhy && o === card.answer, bad = showWhy && !good && o === answers[card.id];
              return (
                <button key={o} type="button" disabled={showWhy} onClick={() => answer(o)}
                  style={{ minHeight: phone ? 44 : 34, padding: '4px 14px', borderRadius: 8, cursor: showWhy ? 'default' : 'pointer', fontSize: 13, fontWeight: 700, fontFamily: card.code ? 'var(--font-mono)' : 'inherit', overflowWrap: 'anywhere', textAlign: 'left',
                    background: good ? '#3ddc9722' : bad ? '#ff6b6b22' : '#1b2338', border: `1px solid ${good ? '#3ddc97' : bad ? '#ff6b6b' : '#33405e'}`, color: good ? '#3ddc97' : bad ? '#ffa3a3' : '#eef1f8' }}>
                  {good ? '✓ ' : bad ? '✕ ' : ''}{o}
                </button>
              );
            })}
          </div>
          {showWhy && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
              <span style={{ fontSize: 13, color: '#c9d1e2', lineHeight: 1.4 }}>{card.why}</span>
              <button type="button" onClick={() => { setShowWhy(false); setOpen(false); }} style={{ minHeight: phone ? 44 : 32, padding: '0 16px', borderRadius: 8, border: 0, background: '#35c4e6', color: '#06212a', fontWeight: 800, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>Back to code</button>
            </div>
          )}
        </div>
      )}
    </section>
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
  battle = false,   // missions: fight the mission's villain while coding
  firstStrike = false, // missions: the player picked the right tool in the briefing
  attemptNumber = 0, // missions: the parent counts the attempts, and there is no limit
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
  const [fight, setFight] = useState(NEW_FIGHT);
  const battleStats = useRef({}); // time, attacks blocked and best streak, for the result screen
  const act = (type, data) => { if (battle) setFight(f => ({ ...f, ...data, type, n: f.n + 1 })); };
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
    setFight(NEW_FIGHT);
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
      act(data.success ? 'ran' : 'crash', { ran: true });
    } catch (err) {
      act('down');
      setResult({ success: false, stdout: '', stderr: err.message, elapsed: Date.now() - start });
      setActiveOut('output');
    } finally {
      setRunning(false);
    }
  };

  // Runs every test. In a mission each one lands as a hit or a block the moment it finishes.
  const fightTests = async () => {
    act('attack', { pips: testCases.map(() => 'wait'), combo: 0, prev: fight.best, fail: null });
    const results = await runTestCases(code, langConfig, sig, testCases, battle ? (r, i) => {
      if (r.error) return; // the code runner's problem, not the player's
      setFight(f => {
        const pips = (f.pips || []).map((p, j) => (j === i ? (r.passed ? 'hit' : 'miss') : p));
        return { ...f, n: f.n + 1, type: r.passed ? 'hit' : 'miss', pips, combo: r.passed ? f.combo + 1 : 0, best: Math.max(f.best, pips.filter(p => p === 'hit').length) };
      });
    } : undefined);
    if (battle) await new Promise(done => setTimeout(done, 600)); // let the last hit land first
    const bad = results.findIndex(r => !r.passed);
    if (results.some(r => r.error)) act('down');
    else act('tested', { fail: bad < 0 ? null : `Look at test ${bad + 1}: ${results[bad].stderr ? 'it crashed' : `expected ${results[bad].expected}, got ${results[bad].output || 'nothing'}`}` });
    return results;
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
    try {
      const results = await fightTests();
      setTestResults(results);
      const passed = results.filter(r => r.passed).length;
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
    try {
      const results = testCases.length
        ? await fightTests()
        : [];

      // The code runner itself was unreachable: say so, and don't use up an attempt.
      if ((mockInterview || attemptNumber) && results.length && results.every(r => r.error && !r.error.startsWith('Could not read'))) {
        throw new Error(results[0].error);
      }

      if (openId.current === submittedId) {
        setTestResults(results);
        setActiveOut('tests');
      }

      if (results.length && results.every(r => r.passed)) act('ko', { ko: true });
      const res = await onSubmit(code, langId, results, battleStats.current);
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

  const battleBar = battle && (
    <BattleBar key={problem?.id} problem={problem} fight={fight} code={code} phone={phone} firstStrike={firstStrike} uid={user?.uid} statsRef={battleStats} compact={phone && view === 'code'}
      onShowTests={() => { setView('results'); setActiveOut('tests'); }} />
  );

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

      {phone && battleBar}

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
        {!phone && battleBar}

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
              Hints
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
              {battle ? '⚔ Test' : 'Test'}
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
            onChange={setCode}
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
              if (onBack && !battle) onBack(); // a mission shows its result screen next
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
