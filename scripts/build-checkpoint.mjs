// Reproducible allow-listed static output for the review checkpoint.
console.info(`[security-build-20261022] node=${process.version}`);
import './verify-homepage.mjs';
import './verify-catalog.mjs';
import './verify-day-cycle-hero.mjs';
import './verify-nara.mjs';
import './verify-works-freeform.mjs';
import './package-checkpoint.mjs';
import { readFileSync, cpSync, existsSync } from 'node:fs';
const { stage } = JSON.parse(readFileSync('qa/checkpoint-20260906/package.json', 'utf8'));
if (existsSync('public')) throw Error('Refusing to merge into existing public output. Build in a fresh checkout.');
cpSync(`${stage}/public`, 'public', { recursive: true, errorOnExist: true, force: false });
