import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** ¿Existe este fichero en /public? Se evalúa en build: sin enlaces rotos. */
export const publicFileExists = (path: string | null | undefined) =>
  Boolean(path) && existsSync(join(process.cwd(), 'public', path!));
