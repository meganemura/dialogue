// The dialogue command: build a folder of dialogue articles into a static site, or serve it while you write.

import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { build } from './build.ts';

const USAGE = `Usage:
  dialogue build <folder|file.md> [--out <folder>]   write the site (default: _site)
  dialogue serve <folder|file.md> [--port <n>]       serve it, rebuilt on every request (default port: 4321)
`;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif',
};

export function main(argv: string[]): number {
  const [command, input, ...rest] = argv;
  const flag = (name: string) => {
    const k = rest.indexOf(name);
    return k >= 0 ? rest[k + 1] : undefined;
  };
  if (!command || !input || command === '--help' || command === '-h') {
    process.stdout.write(USAGE);
    return command ? 0 : 2;
  }
  if (command === 'build') {
    const out = resolve(flag('--out') ?? '_site');
    const site = build(resolve(input), { exclude: out });
    for (const [path, content] of site) {
      const file = join(out, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    process.stdout.write(`wrote ${site.size} files to ${out}\n`);
    return 0;
  }
  if (command === 'serve') {
    const port = Number(flag('--port') ?? 4321);
    const root = resolve(input);
    createServer((req, res) => {
      let path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname).replace(/^\/+/, '');
      if (path === '' || path.endsWith('/')) path += 'index.html';
      try {
        const site = build(root);
        const body = site.get(path) ?? (site.size && path === 'index.html' ? site.get([...site.keys()].find((k) => k.endsWith('.html'))!) : undefined);
        if (body === undefined) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(body);
      } catch (error) {
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(String((error as Error).stack ?? error));
      }
    }).listen(port, () => process.stdout.write(`serving ${root} at http://localhost:${port}/\n`));
    return -1;
  }
  process.stderr.write(USAGE);
  return 2;
}
