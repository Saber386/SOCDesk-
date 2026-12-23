// Device agent: host-level monitoring for the machine this runs on
// (process execution, network connections, auth/login events, file
// integrity). Ships everything to the same SOCDesk manager the web
// collectors use, tagged with source: 'device-*'.
//
// Some of this needs root to see everything (other users' process
// cmdlines, full auth.log, process-attributed network connections) —
// run with `sudo npm run device-agent` for full visibility, or without
// sudo for a reduced (but still useful) view of your own activity.

import 'dotenv/config';
import { startProcessWatch } from './process-watch.js';
import { startNetworkWatch } from './network-watch.js';
import { startAuthWatch } from './auth-watch.js';
import { startFimWatch } from './fim-watch.js';

console.log('[device-agent] starting host monitoring...');
if (process.getuid && process.getuid() !== 0) {
  console.log('[device-agent] not running as root — process/network attribution and auth.log access may be limited');
}

startProcessWatch();
startNetworkWatch();
startAuthWatch();
startFimWatch();
