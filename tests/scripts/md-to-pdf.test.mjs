// Local conversion checks. Only the generated fixtures and headless Chrome are used.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const script = fileURLToPath(new URL('../../scripts/md-to-pdf.sh', import.meta.url));
const diagram = '~~~mermaid\nflowchart LR\nAlpha --> Beta\n~~~\n';

function fixture(t, source = '# Fixture\n\n' + diagram) {
  const dir = mkdtempSync(join(tmpdir(), 'md-to-pdf-test-'));
  const input = join(dir, 'file with spaces.md');
  const pdf = join(dir, 'file with spaces.pdf');
  writeFileSync(input, source);
  t.after(() => {
    try {
      assert.equal(readFileSync(input, 'utf8'), source);
      assert.equal(readdirSync(dir).some(name => name.startsWith('.md-to-pdf-')), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  return { dir, input, pdf };
}

test('default output, local image, code and a wide diagram between portrait pages', async t => {
  const { dir, input, pdf } = fixture(t, [
    '# Fixture', '', '## Start', '', '![An image](drawing.svg)', '',
    '~~~js', 'const x = 1;', '~~~', '',
    '```mermaid', 'flowchart LR',
    'Alabama --> Baltimore --> California --> Denver --> Evanston --> Florida --> Georgia --> Hawaii',
    '```', '', '## Finish', '', 'Final paragraph.', '',
    '~~~mermaid', 'flowchart TB', 'A --> B', 'subgraph Group', 'B --> C', 'end', '~~~',
  ].join('\n'));
  writeFileSync(join(dir, 'drawing.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="20"><text y="14">Local</text></svg>');
  await run(script, [input]);
  assert.equal(statSync(pdf).mode & 0o777, 0o600);
  const { stdout } = await run('pdftotext', ['-layout', pdf, '-']);
  const pages = stdout.trim().split('\f');
  assert.equal(pages.length, 3);
  assert.match(pages[0], /Contents[\s\S]*Local[\s\S]*const x = 1;/);
  assert.match(pages[1], /Alabama[\s\S]*Hawaii/);
  assert.match(pages[2], /Final paragraph[\s\S]*Group/);
  assert.doesNotMatch(stdout, /flowchart (LR|TB)/);
  const info = await run('pdfinfo', ['-f', '1', '-l', '3', pdf], { env: { ...process.env, LC_ALL: 'C' } });
  const sizes = Array.from(info.stdout.matchAll(/size:\s+([\d.]+) x ([\d.]+) pts/g), m => Number(m[1]) > Number(m[2]));
  assert.deepEqual(sizes, [false, true, false]);
});

test('plain Markdown with no diagrams and an explicit output path', async t => {
  const { dir, input } = fixture(t, 'Just text.');
  const output = join(dir, 'plain.pdf');
  await run(script, [input, output]);
  const { stdout } = await run('pdftotext', [output, '-']);
  assert.match(stdout, /Just text\./);
  assert.doesNotMatch(stdout, /Contents/);
});

const chain = (prefix, count) => Array.from({ length: count }, (_, i) => prefix + i).join(' --> ');
const tallGroup = name => [
  '~~~mermaid', 'flowchart TB', 'subgraph ' + name, 'direction TB',
  chain(name + 'Step', 24), 'end', '~~~', '',
].join('\n');

test('default mode handles multiple tall groups and repeats each title without losing nodes', async t => {
  const { input, pdf } = fixture(t, [tallGroup('North'), diagram, tallGroup('South')].join('\n'));
  const { stdout, stderr } = await run(script, [input]);
  assert.equal(stderr, '');
  assert.match(stdout, /Diagram 1 .*overview \+ \d+ landscape/);
  assert.match(stdout, /Diagram 2 .*single page/);
  assert.match(stdout, /Diagram 3 .*overview \+ \d+ landscape/);
  const text = (await run('pdftotext', ['-layout', pdf, '-'])).stdout;
  assert.equal(text.match(/View details/g)?.length, 2);
  for (const name of ['North', 'South']) {
    const pages = text.split('\f').filter(p => p.includes('Detail ') && p.includes(name));
    assert.ok(pages.length >= 2);
    assert.ok(pages.every(p => p.trimStart().startsWith(name)));
    for (let i = 1; i < pages.length; i++) {
      const key = String.fromCharCode(64 + i) + '1';
      assert.ok(pages[i - 1].includes(key) && pages[i].includes(key));
    }
    const nodes = pages.join(' ').match(new RegExp(name + 'Step[0-9]+', 'g'));
    assert.deepEqual(nodes, Array.from({ length: 24 }, (_, i) => name + 'Step' + i));
  }
});

test('keeps exactly 9 pt and enlarges a smaller label even in a short flowchart', async t => {
  const sample = pixels => [
    '~~~mermaid', '%%{init: {"theme":"base","themeVariables":{"fontSize":"' + pixels + 'px"}}}%%',
    'flowchart TB', 'Alpha --> Beta', '~~~', '',
  ].join('\n');
  const { input } = fixture(t, sample(12) + '\n' + sample(11));
  const { stdout, stderr } = await run(script, [input]);
  assert.equal(stderr, '');
  assert.match(stdout, /Diagram 1 9\.00 pt single page/);
  assert.match(stdout, /Diagram 2 8\.25 pt overview \+ 1 landscape/);
});

test('wide charts split across columns and a subsequent tall chart still splits down rows', async t => {
  const { input, pdf } = fixture(t, [
    '~~~mermaid', 'flowchart LR', chain('Wide', 30), '~~~', '', tallGroup('Vertical'),
  ].join('\n'));
  const { stdout, stderr } = await run(script, [input]);
  assert.equal(stderr, '');
  assert.match(stdout, /Diagram 1 .*overview \+ \d+ linked A4/);
  const text = (await run('pdftotext', ['-layout', pdf, '-'])).stdout;
  assert.equal(text.match(/View details/g)?.length, 2);
  const pages = text.split('\f').filter(p => p.includes('Detail ') && p.includes('Wide'));
  assert.ok(pages.length >= 2);
  assert.deepEqual(pages.join(' ').match(/Wide\d+/g), Array.from({ length: 30 }, (_, i) => 'Wide' + i));
  assert.match(text, /Vertical[\s\S]*Detail 2 of/);
});

test('a two-dimensional layout protects every node and preserves nominal print size', async t => {
  // Exceed even the long edge of portrait A4 in both directions.
  const rows = Array.from({ length: 11 }, (_, i) => chain('Branch' + i + 'Stage', 26));
  const { input, pdf } = fixture(t, [
    '# Fixture', '', '| Code | Description |', '|---|---|', '| ' + 'longword'.repeat(25) + ' | Body |', '',
    '~~~mermaid', 'flowchart TB', ...rows, '~~~',
  ].join('\n'));
  const { stdout, stderr } = await run(script, [input]);
  assert.equal(stderr, '');
  assert.match(stdout, /overview \+ \d+ linked A4/);
  const text = (await run('pdftotext', ['-bbox', pdf, '-'])).stdout;
  const pages = text.split('<page ').filter(p => p.includes('>Detail<'));
  assert.ok(pages.length >= 4);
  const words = Array.from(pages.join('').matchAll(/yMin="([\d.]+)"[^>]*yMax="([\d.]+)">(Branch\d+Stage\d+)</g));
  assert.deepEqual(words.map(m => m[3]).sort(), rows.flatMap(r => r.split(' --> ')).sort());
  assert.ok(words.every(m => Number(m[2]) - Number(m[1]) >= 9));
  // Each branch spans more than one page and each page holds only a subset of branches.
  assert.ok(pages.every(p => new Set(p.match(/Branch\d+Stage/g)).size < rows.length));
  assert.ok(rows.every((_, i) => pages.filter(p => p.includes('Branch' + i + 'Stage')).length > 1));
});

test('dark and light backgrounds stay local to each diagram, including enlarged views', async t => {
  const { input, pdf } = fixture(t, [
    '~~~mermaid',
    '%%{init: {"theme":"base","themeVariables":{"background":"#202a39","lineColor":"#ffffff"}}}%%',
    'flowchart LR', chain('Dark', 25), '~~~', '',
    '~~~mermaid', 'flowchart LR', chain('Light', 8), '~~~',
  ].join('\n'));
  const { stderr } = await run(script, [input]);
  assert.equal(stderr, '');
  const pages = (await run('pdftotext', ['-layout', pdf, '-'])).stdout.trim().split('\f');
  assert.ok(pages.length >= 4);
  for (const [i, page] of pages.entries()) {
    const { stdout } = await run('pdftoppm', ['-f', String(i + 1), '-singlefile', '-scale-to', '480', pdf],
      { encoding: 'buffer' });
    const navy = Buffer.from([32, 42, 57]);
    assert.equal(stdout.includes(navy), page.includes('Dark'));
  }
});

test('a dark theme in Mermaid front matter is honored in overview-only mode', async t => {
  const { input, pdf } = fixture(t, [
    '~~~mermaid', '---', 'config:', '  theme: dark', '---',
    'flowchart LR', chain('Night', 12), '~~~',
  ].join('\n'));
  await run(script, ['--no-split', input]);
  const { stdout } = await run('pdftoppm', ['-singlefile', '-scale-to', '480', pdf], { encoding: 'buffer' });
  const dark = Buffer.from([51, 51, 51]);
  assert.ok(stdout.includes(Buffer.concat(Array(20).fill(dark))));
});

test('manual mode does not silently switch to a column layout', async t => {
  const { input, pdf } = fixture(t, ['~~~mermaid', 'flowchart LR', chain('Wide', 30), '~~~'].join('\n'));
  await assert.rejects(run(script, ['--split-diagram', '1', input]), { code: 1, stderr: /no safe page breaks/ });
  assert.equal(existsSync(pdf), false);
});

test('an indivisible oversized node warns and leaves the following chart usable', async t => {
  const { input, pdf } = fixture(t, [
    '~~~mermaid', 'flowchart TB', 'A["Start' + '<br/>Next'.repeat(70) + '"] --> End',
    '~~~', '', tallGroup('Vertical'),
  ].join('\n'));
  const { stderr } = await run(script, [input]);
  assert.match(stderr, /diagram 1 .*keeping overview only: no safe page breaks/);
  const text = (await run('pdftotext', ['-layout', pdf, '-'])).stdout;
  assert.match(text, /Start[\s\S]*End/);
  assert.equal(text.match(/View details/g)?.length, 1);
  assert.match(text, /Vertical[\s\S]*Detail 2 of/);
});

test('--no-split preserves the overview and omits all details', async t => {
  const { input, pdf } = fixture(t, tallGroup('Overview'));
  await run(script, ['--no-split', input]);
  const text = (await run('pdftotext', ['-layout', pdf, '-'])).stdout;
  assert.match(text, /OverviewStep0[\s\S]*OverviewStep23/);
  assert.doesNotMatch(text, /View details|Detail 1 of/);
});

test('manual mode still refuses to paginate inside a tall group', async t => {
  const { input, pdf } = fixture(t, tallGroup('Together'));
  await assert.rejects(run(script, ['--split-diagram', '1', input]), { code: 1, stderr: /no safe page breaks/ });
  assert.equal(existsSync(pdf), false);
});

test('an unsupported small-print sequence diagram gets a warning and a complete overview', async t => {
  const { input, pdf } = fixture(t, [
    '~~~mermaid', 'sequenceDiagram',
    ...Array.from({ length: 45 }, (_, i) => 'Sender->>Receiver: Message' + i), '~~~',
  ].join('\n'));
  const { stderr } = await run(script, [input]);
  assert.match(stderr, /diagram 1 .*keeping overview only: only Mermaid flowcharts/);
  const text = (await run('pdftotext', ['-layout', pdf, '-'])).stdout;
  assert.match(text, /Message0[\s\S]*Message44/);
  assert.doesNotMatch(text, /View details|Detail 1 of/);
});

test('rejects conflicting overrides without publishing', async t => {
  const { input, pdf } = fixture(t);
  await assert.rejects(run(script, ['--no-split', '--split-diagram', '1', input]), { code: 2 });
  assert.equal(existsSync(pdf), false);
});

test('splitting only the selected chart keeps its overview and whole groups with matching keys', async t => {
  const { input, pdf } = fixture(t, [
    '# Fixture', '', diagram, '## Workflow', '', '~~~mermaid', 'flowchart TB',
    'subgraph Before', chain('First', 9), 'end',
    'subgraph After', chain('Second', 9), 'end',
    'First8 -->|handoff| Second0', '~~~', '', 'Following paragraph.',
  ].join('\n'));
  await run(script, ['--split-diagram', '2', input]);
  const { stdout } = await run('pdftotext', ['-layout', pdf, '-']);
  const pages = stdout.trim().split('\f');
  assert.equal(pages.length, 5);
  assert.match(pages[0], /Alpha/);
  assert.match(pages[1], /View details[\s\S]*First0[\s\S]*Second8/);
  assert.match(pages[2], /Part 1 of 2[\s\S]*First0[\s\S]*First8[\s\S]*A1/);
  assert.match(pages[3], /Part 2 of 2[\s\S]*A1[\s\S]*Second0[\s\S]*Second8/);
  assert.match(pages[4], /Following paragraph/);
  assert.equal(pages.slice(2, 4).join('').match(/handoff/g)?.length, 1);
  assert.doesNotMatch(pages[2], /Second\d/);
  assert.doesNotMatch(pages[3], /First\d/);
});

test('rejects a nonpositive diagram number', async t => {
  const { input, pdf } = fixture(t);
  await assert.rejects(run(script, ['--split-diagram', '0', input]), { code: 2, stderr: /positive/ });
  assert.equal(existsSync(pdf), false);
});

test('rejects a selection outside the document', async t => {
  const { input, pdf } = fixture(t);
  await assert.rejects(run(script, ['--split-diagram', '2', input]), { code: 1, stderr: /found 1/ });
  assert.equal(existsSync(pdf), false);
});

test('an oversized indivisible group fails instead of cutting through the box', async t => {
  const { input, pdf } = fixture(t, [
    '~~~mermaid', 'flowchart TB', 'subgraph Together', chain('Task', 24), 'end', '~~~',
  ].join('\n'));
  await assert.rejects(run(script, ['--split-diagram', '1', input]), { code: 1, stderr: /no safe page breaks/ });
  assert.equal(existsSync(pdf), false);
});

test('leaves an existing destination untouched', async t => {
  const { input, pdf } = fixture(t);
  writeFileSync(pdf, 'preserve this');
  await assert.rejects(run(script, [input]), { code: 2 });
  assert.equal(readFileSync(pdf, 'utf8'), 'preserve this');
});

test('rejects a missing input before starting Chrome', async t => {
  const { dir, pdf } = fixture(t);
  await assert.rejects(run(script, [join(dir, 'absent.md'), pdf]), { code: 2 });
  assert.equal(existsSync(pdf), false);
});

test('malformed diagram fails without echoing its content or publishing a PDF', async t => {
  const { input, pdf } = fixture(t, '~~~mermaid\ninvalid SOMETHING_PRIVATE\n~~~');
  await assert.rejects(run(script, [input]), error => {
    assert.match(error.stderr, /Mermaid diagram 1/);
    assert.doesNotMatch(error.stderr + error.stdout, /SOMETHING_PRIVATE/);
    return error.code === 1;
  });
  assert.equal(existsSync(pdf), false);
});

test('remote document images cannot silently disappear or trigger a download', async t => {
  const { input, pdf } = fixture(t, '![](https://example.invalid/remote.png)');
  await assert.rejects(run(script, [input]), { code: 1, stderr: /loading images/ });
  assert.equal(existsSync(pdf), false);
});

test('cancellation during rendering leaves no partial PDF', async t => {
  const { input, pdf } = fixture(t, diagram.repeat(4));
  const pending = run(script, [input]);
  pending.child.stdout.once('data', () => pending.child.kill('SIGTERM'));
  await assert.rejects(pending, { code: 130, stderr: /cancelled/ });
  assert.equal(existsSync(pdf), false);
});

test('competing writers publish exactly one complete document', async t => {
  const { input, pdf } = fixture(t);
  const results = await Promise.allSettled([run(script, [input]), run(script, [input])]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.match(results.find(result => result.status === 'rejected').reason.stderr, /publishing|unused/);
  const { stdout } = await run('pdftotext', [pdf, '-']);
  assert.match(stdout, /Alpha[\s\S]*Beta/);
});
