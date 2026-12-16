import { readFileSync } from 'node:fs';

import { parse } from 'dotenv';

import { checkDeployment } from './deploymentPreflight.js';

function main(): void {
  const [backendPath, frontendPath, apiOrigin, mode = 'preview'] = process.argv.slice(2);

  if (
    process.argv.length < 5 ||
    process.argv.length > 6 ||
    !backendPath ||
    !frontendPath ||
    !apiOrigin ||
    (mode !== 'preview' && mode !== 'live')
  ) {
    console.error('Usage: pnpm release:preflight <api env file> <web env file> <API HTTPS origin> [preview|live]');
    process.exitCode = 1;
    return;
  }

  try {
    const backend = parse(readFileSync(backendPath));
    const frontend = parse(readFileSync(frontendPath));
    const issues = checkDeployment(backend, frontend, apiOrigin, mode);

    if (issues.length > 0) {
      for (const issue of issues) {
        console.error('FAIL ' + issue);
      }

      process.exitCode = 1;
      return;
    }

    process.stdout.write(`PASS Deployment configuration checks for ${mode} mode.\n`);
    process.stdout.write(
      'No services were contacted. External provider, environment and owner acceptance remain required.\n',
    );
  } catch {
    console.error('FAIL Could not read or check the supplied deployment snapshots.');
    process.exitCode = 1;
  }
}

main();
