export function generateBag() {
  const pieces = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }
  return pieces;
}

export class Randomizer {
  constructor() {
    this.queue = [];
    this.fillQueue();
  }

  fillQueue() {
    while (this.queue.length < 14) { // Keep enough for next 5 previews
      this.queue.push(...generateBag());
    }
  }

  next() {
    const piece = this.queue.shift();
    this.fillQueue();
    return piece;
  }

  getQueue(count = 5) {
    return this.queue.slice(0, count);
  }
}
