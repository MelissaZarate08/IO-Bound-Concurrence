// workers/workerPool.js
const { Worker } = require('worker_threads');
const path = require('path');

class WorkerPool {
  constructor(size = 2) {
    this.size = size;
    this.active = 0;
    // For simplicidad en la práctica, creamos workers por tarea hasta size concurrentes.
    this.queue = [];
  }

  run(taskData) {
    return new Promise((resolve, reject) => {
      const execute = () => {
        this.active++;
        const worker = new Worker(path.resolve(__dirname, 'fileProcessor.js'), { workerData: taskData });
        worker.once('message', msg => {
          this.active--;
          this._next();
          if (msg && msg.ok) resolve(msg.result);
          else reject(new Error(msg && msg.error ? msg.error : 'Worker error'));
        });
        worker.once('error', err => {
          this.active--;
          this._next();
          reject(err);
        });
        worker.once('exit', code => {
          // nothing here; handled by message/error
        });
      };

      if (this.active < this.size) {
        execute();
      } else {
        this.queue.push(execute);
      }
    });
  }

  _next() {
    const fn = this.queue.shift();
    if (fn) fn();
  }
}

module.exports = WorkerPool;
