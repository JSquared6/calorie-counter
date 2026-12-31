// Checks the rules that no test can see: is every file kept offline, does nothing call another website, do the version
// numbers agree, do the modules keep to their layers?   npm run check
//
// It only reads. A ✗ fails the check, a ⚠ is something to look at.
import { checkAddresses } from './check/addresses.js';
import { checkArchitecture } from './check/architecture.js';
import { checkDocumentation } from './check/documentation.js';
import { checkInstall } from './check/install.js';
import { checkLeftovers } from './check/leftovers.js';
import { checkNoOutsideRequests } from './check/no-outside-requests.js';
import { checkOfflineFiles } from './check/offline-files.js';
import { anyFailed } from './check/report.js';
import { checkSecurityPolicy } from './check/security-policy.js';
import { checkStyles } from './check/styles.js';
import { checkVersionsAndNames } from './check/versions.js';

checkOfflineFiles();
checkNoOutsideRequests();
checkSecurityPolicy();
checkAddresses();
checkVersionsAndNames();
checkInstall();
checkArchitecture();
checkStyles();
checkLeftovers();
checkDocumentation();

console.log(anyFailed() ? '\nSome checks failed.' : '\nAll checks passed.');
process.exitCode = anyFailed() ? 1 : 0;
