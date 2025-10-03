// cluster.js
const cluster = require('cluster');
const os = require('os');

if (cluster.isPrimary) {
  console.log(`[master] PID ${process.pid} arrancando. CPUs: ${os.cpus().length}`);

  const cpus = Math.max(1, os.cpus().length);
  for (let i = 0; i < cpus; i++) cluster.fork();

  cluster.on('exit', (worker, code, signal) => {
    console.log(`[master] Worker ${worker.process.pid} murió (code=${code}, signal=${signal}). Reiniciando...`);
    cluster.fork();
  });
} else {
  require('./server');
}
