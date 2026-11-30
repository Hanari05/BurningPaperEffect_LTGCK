import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, relative } from 'node:path';

const embedded = value => /^(?:data:|blob:|#)/i.test(value.trim());
const attribute = (tag, name) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  .exec(tag)?.slice(1).find(value => value !== undefined);

/** Kiểm tra tham chiếu tĩnh; CSP và kiểm tra trình duyệt bổ sung cho hành vi runtime. */
export function inspectSingleFile(html) {
  const errors = [];
  if (!/<html\b/i.test(html) || !/<canvas\b/i.test(html)) errors.push('Thiếu HTML/canvas của ứng dụng.');
  if (!/<script\b[^>]*>\s*[^<]/i.test(html)) errors.push('Chưa nhúng JavaScript.');
  if (!/<style\b/i.test(html)) errors.push('Chưa nhúng CSS.');
  const policyTag = html.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i)?.[0];
  const policy = policyTag && attribute(policyTag, 'content')?.replace(/&#39;|&#x27;|&apos;/gi, "'");
  if (!policy || !/connect-src 'none'/.test(policy)) {
    errors.push('Thiếu chính sách chặn yêu cầu tải tài nguyên ngoài tại runtime.');
  }
  if (!/id="third-party-licenses"/.test(html)) errors.push('Thiếu thông báo giấy phép đã nhúng.');

  // Bỏ nội dung script để không hiểu nhầm các chuỗi HTML bên trong thư viện là thẻ thật.
  const markup = html.replace(/(<script\b[^>]*>)[\s\S]*?<\/script\s*>/gi, '$1</script>');
  for (const match of markup.matchAll(/<(script|link|img|source|video|audio|iframe|object)\b[^>]*>/gi)) {
    const [tag, name] = match;
    const url = attribute(tag, name.toLowerCase() === 'link' ? 'href' : name.toLowerCase() === 'object' ? 'data' : 'src');
    if (url && !embedded(url)) errors.push(`Còn tài nguyên ngoài HTML: ${url}`);
    const srcset = attribute(tag, 'srcset');
    if (srcset) errors.push('srcset cần được thay bằng tài nguyên nhúng trước khi bàn giao.');
    const poster = attribute(tag, 'poster');
    if (poster && !embedded(poster)) errors.push(`Còn poster ngoài HTML: ${poster}`);
  }
  for (const match of markup.matchAll(/url\(\s*['"]?([^\s'"\)]+)[\s'"\)]/gi)) {
    if (!embedded(match[1])) errors.push(`Còn URL CSS ngoài HTML: ${match[1]}`);
  }
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/\btype\s*=\s*["']application\/json["']/i.test(match[1])) continue;
    if (/(?:^|[;\n])\s*import\s*(?:["'{*]|\w+\s+from)/m.test(match[2])
      || /\bimport\s*\(/.test(match[2])) errors.push('Còn import JavaScript tải tệp khác.');
  }
  return errors;
}

async function listFiles(directory) {
  const files = [];
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const target = resolve(directory, item.name);
    files.push(...(item.isDirectory() ? await listFiles(target) : [target]));
  }
  return files;
}

export async function verifyBuild(directory) {
  const folder = resolve(directory);
  const files = await listFiles(folder);
  if (files.length !== 1 || relative(folder, files[0]) !== 'index.html') {
    throw new Error(`Bản build phải chỉ có index.html; hiện có: ${files.map(f => relative(folder, f)).join(', ')}`);
  }
  const html = await readFile(files[0], 'utf8');
  const errors = inspectSingleFile(html);
  if (errors.length) throw new Error(errors.join('\n'));
  return { path: files[0], bytes: Buffer.byteLength(html) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await verifyBuild(process.argv[2] ?? 'dist');
    console.log(`Single-file OK: ${result.bytes} bytes; dist/index.html không cần tệp phụ.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
