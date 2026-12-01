import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import './BouncingDotText.css';

// Smiley faces the ball cycles through as it hops along the text.
const FACES = ['😀', '😃', '😄', '😁', '😆', '😊', '😉', '😎'];
const IMPACT_FACE = '😲'; // face shown the moment it lands on a character
const AFTER_FACE = '😄'; // face right after the bounce

// A smiley ball falls from above onto each character in turn: the character
// bounces once, then the ball hops to the next character. Loops forever.
// Respects prefers-reduced-motion (renders plain text, no animation).
export default function BouncingDotText({ text }) {
  const wrapRef = useRef(null);
  const emojiRef = useRef(null);
  const charRefs = useRef([]);
  const [face, setFace] = useState(FACES[0]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const emoji = emojiRef.current;
    if (!wrap || !emoji) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let tl = null;
    let timer = null;

    const build = () => {
      if (tl) tl.kill();
      const chars = charRefs.current.filter(Boolean);
      if (!chars.length) return;
      const emojiW = emoji.offsetWidth || 16;
      // Centre of each character, relative to the wrapper (the emoji's offset parent).
      const centers = chars.map((el) => el.offsetLeft + el.offsetWidth / 2 - emojiW / 2);
      const isSpace = chars.map((el) => el.textContent === ' ' || el.textContent === '\u00A0');

      gsap.set(emoji, { x: centers[0], y: -26 });
      tl = gsap.timeline({ repeat: -1, repeatDelay: 2.2 });

      chars.forEach((el, i) => {
        const cx = centers[i];
        if (isSpace[i]) {
          // Glide over spaces without falling or bouncing.
          tl.to(emoji, { x: cx, duration: 0.1, ease: 'power1.inOut' });
          return;
        }
        tl.call(() => setFace(FACES[i % FACES.length]));
        tl.to(emoji, { y: -26, duration: 0.07, ease: 'power1.out' }); // rise
        tl.to(emoji, { x: cx, duration: 0.09, ease: 'power1.inOut' }, '<'); // slide over
        tl.to(emoji, { y: 0, duration: 0.08, ease: 'power2.in', onStart: () => setFace(IMPACT_FACE) }); // fall
        tl.add(() => {
          // The character bounces once (down, overshoot up, settle).
          gsap.to(el, {
            keyframes: [
              { y: 5, duration: 0.09, ease: 'power2.in' },
              { y: -4, duration: 0.1 },
              { y: 0, duration: 0.11, ease: 'power2.out' },
            ],
          });
          setFace(AFTER_FACE);
        });
      });
    };

    build();
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(build, 200);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(timer);
      if (tl) tl.kill();
    };
  }, [text]);

  return (
    <span className="bdt-wrap" ref={wrapRef}>
      <span className="bdt-emoji" ref={emojiRef} aria-hidden="true">
        {face}
      </span>
      {text.split('').map((ch, i) => (
        <span
          key={i}
          ref={(el) => {
            charRefs.current[i] = el;
          }}
          className="bdt-char"
        >
          {ch === ' ' ? '\u00A0' : ch}
        </span>
      ))}
    </span>
  );
}
