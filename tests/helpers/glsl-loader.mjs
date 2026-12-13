import { readFile } from 'node:fs/promises';

export async function load(url, context, nextLoad) {
    const fileUrl = new URL(url);

    if (
        fileUrl.protocol === 'file:' &&
        fileUrl.pathname.endsWith('.glsl') &&
        fileUrl.search === '?raw'
    ) {
        fileUrl.search = '';

        const shader = await readFile(
            fileUrl,
            'utf8'
        );

        return {
            format: 'module',
            shortCircuit: true,
            source: `export default ${JSON.stringify(shader)};`,
        };
    }

    return nextLoad(url, context);
}