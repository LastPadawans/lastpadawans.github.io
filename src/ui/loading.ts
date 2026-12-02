// Loading state: an igniting lightsaber and a random Star Wars quote (in English, on purpose).
import { escape } from './html.ts';

export interface Quote {
  text: string;
  by: string;
}

export const QUOTES: readonly Quote[] = [
  { text: 'Patience you must have, my young Padawan.', by: 'Yoda' },
  { text: 'Do. Or do not. There is no try.', by: 'Yoda' },
  { text: 'Always in motion is the future.', by: 'Yoda' },
  { text: 'The Force will be with you. Always.', by: 'Obi-Wan Kenobi' },
  { text: 'Hello there!', by: 'Obi-Wan Kenobi' },
  { text: "These aren't the droids you're looking for.", by: 'Obi-Wan Kenobi' },
  { text: "Help me, Obi-Wan Kenobi. You're my only hope.", by: 'Leia Organa' },
  { text: 'Never tell me the odds!', by: 'Han Solo' },
  { text: "Great, kid. Don't get cocky.", by: 'Han Solo' },
  { text: "Chewie, we're home.", by: 'Han Solo' },
  { text: 'I find your lack of faith disturbing.', by: 'Darth Vader' },
  { text: "It's a trap!", by: 'Admiral Ackbar' },
  { text: 'Rebellions are built on hope.', by: 'Jyn Erso' },
  { text: 'I am one with the Force, and the Force is with me.', by: 'Chirrut Îmwe' },
  { text: 'Stay on target.', by: 'Gold Five' },
  { text: 'This is the way.', by: 'The Mandalorian' },
];

let last = -1;

/** A random quote, never the same one twice in a row. */
export function randomQuote(random: () => number = Math.random): Quote {
  let index = Math.floor(random() * QUOTES.length);
  if (index === last) index = (index + 1) % QUOTES.length;
  last = index;
  return QUOTES[index];
}

/** Markup for a loading block. Screen readers hear "A carregar" plus the quote. */
export function renderLoading(quote: Quote = randomQuote()): string {
  return `
    <div class="loading" role="status">
      <span class="loading__saber" aria-hidden="true"></span>
      <span class="visually-hidden">A carregar.</span>
      <blockquote class="loading__quote" lang="en">
        <p>“${escape(quote.text)}”</p>
        <footer class="loading__by">— ${escape(quote.by)}</footer>
      </blockquote>
    </div>`;
}
