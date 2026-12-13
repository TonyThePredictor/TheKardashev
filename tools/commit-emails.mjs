#!/usr/bin/env node
// Keeps personal email addresses out of the history.
// Every author, committer and Co-authored-by address must match ALLOWED.
// Personal webmail is named only by domain here, never by address.
//
//   node tools/commit-emails.mjs <rev-range>...   check commits, e.g. origin/main..HEAD
//   node tools/commit-emails.mjs --next            check the identity the next commit will use
//   node tools/commit-emails.mjs --message <file>  check Co-authored-by lines in a commit message
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ALLOWED = [
  /^\d+\+[\w.-]+@users\.noreply\.github\.com$/i, // GitHub noreply (id+login)
  /^[\w.-]+@users\.noreply\.github\.com$/i, // older GitHub noreply form
  /^noreply@github\.com$/i, // GitHub web-flow committer
  /^noreply@anthropic\.com$/i, // Claude co-author and committer
];
const PERSONAL = /@(gmail|googlemail|hotmail|outlook|live|yahoo|icloud|me|proton|protonmail)\./i;
const OWN = '26965771+TonyThePredictor@users.noreply.github.com';

const ok = (email) => ALLOWED.some((re) => re.test(email.trim()));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const trailers = (text) =>
  [...text.matchAll(/^co-authored-by:.*<([^>]*)>/gim)].map((m) => m[1]);

function why(email) {
  return PERSONAL.test(email) ? 'a personal address' : 'not an allowed noreply address';
}

const problems = [];
const args = process.argv.slice(2);

if (args[0] === '--next') {
  for (const v of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']) {
    const email = (git('var', v).match(/<([^>]*)>/) || [])[1] || '';
    if (!ok(email)) problems.push(`${v === 'GIT_AUTHOR_IDENT' ? 'author' : 'committer'} <${email}> is ${why(email)}`);
  }
} else if (args[0] === '--message') {
  const text = readFileSync(args[1], 'utf8').replace(/^#.*$/gm, '');
  for (const email of trailers(text)) if (!ok(email)) problems.push(`Co-authored-by <${email}> is ${why(email)}`);
} else {
  if (!args.length) {
    console.error('usage: node tools/commit-emails.mjs <rev-range>... | --next | --message <file>');
    process.exit(2);
  }
  const log = git('log', '--format=%H%x00%ae%x00%ce%x00%B%x01', ...args);
  for (const rec of log.split('\x01')) {
    const [sha, author, committer, body] = rec.replace(/^\n/, '').split('\x00');
    if (!sha) continue;
    const short = sha.slice(0, 9);
    if (!ok(author)) problems.push(`${short} author <${author}> is ${why(author)}`);
    if (!ok(committer)) problems.push(`${short} committer <${committer}> is ${why(committer)}`);
    for (const email of trailers(body || '')) if (!ok(email)) problems.push(`${short} Co-authored-by <${email}> is ${why(email)}`);
  }
}

if (problems.length) {
  console.error('Commit email check failed:\n  ' + problems.join('\n  '));
  console.error(`\nUse the GitHub noreply address:\n  git config user.email ${OWN}`);
  console.error('To fix commits already made: git rebase --exec "git commit --amend --no-edit --reset-author" <base>');
  console.error('Never merge with the GitHub web button: merge locally and push.');
  process.exit(1);
}
