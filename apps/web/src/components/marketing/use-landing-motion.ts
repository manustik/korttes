import { type RefObject, useEffect } from 'react';

// Loaded only on the marketing page; app routes do not pay the animation cost.
export function useLandingMotion(root: RefObject<HTMLDivElement | null>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    async function setup() {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ]);
      if (disposed || !root.current) return;
      const element = root.current;
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add(
        '(prefers-reduced-motion: no-preference)',
        () => {
          const select = gsap.utils.selector(element);
          const floating = select('.landing-hero-phones .landing-phone').map((phone, index) =>
            gsap.to(phone, {
              y: index === 0 ? -18 : 14,
              rotation: index === 0 ? 2 : -1.5,
              duration: index === 0 ? 3 : 3.8,
              ease: 'sine.inOut',
              repeat: -1,
              yoyo: true,
              paused: true,
            }),
          );
          const orbit = gsap.to(select('.landing-hero-orbit'), {
            rotation: 360,
            duration: 45,
            repeat: -1,
            ease: 'none',
            paused: true,
          });
          const continuous = [...floating, orbit];
          const syncPlayback = () => {
            const rect = element.querySelector('.landing-hero-visual')?.getBoundingClientRect();
            const visible = rect && rect.bottom > 0 && rect.top < innerHeight && !document.hidden;
            for (const animation of continuous) visible ? animation.resume() : animation.pause();
          };
          ScrollTrigger.create({
            trigger: select('.landing-hero-visual')[0],
            start: 'top bottom',
            end: 'bottom top',
            onToggle: syncPlayback,
          });
          document.addEventListener('visibilitychange', syncPlayback);
          syncPlayback();
          gsap.from(select('.landing-hero-copy > *'), {
            y: 24,
            opacity: 0,
            duration: 0.7,
            stagger: 0.075,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          });
          for (const target of select(
            '.landing-section-heading, .landing-price-heading, .landing-pro-intro',
          )) {
            gsap.from(target, {
              y: 54,
              opacity: 0,
              duration: 0.8,
              ease: 'power3.out',
              scrollTrigger: { trigger: target, start: 'top 90%', once: true },
              clearProps: 'transform,opacity',
            });
          }
          gsap.from(select('.landing-steps > li'), {
            y: 30,
            opacity: 0,
            stagger: 0.16,
            duration: 0.7,
            scrollTrigger: { trigger: select('.landing-steps')[0], start: 'top 85%', once: true },
            clearProps: 'transform,opacity',
          });
          for (const group of ['.landing-pro-features', '.landing-plans']) {
            const container = select(group)[0];
            if (!container) continue;
            gsap.from(container.children, {
              y: 65,
              opacity: 0,
              scale: 0.96,
              duration: 0.8,
              stagger: 0.14,
              ease: 'power3.out',
              scrollTrigger: { trigger: container, start: 'top 90%', once: true },
              clearProps: 'transform,opacity',
            });
          }
          gsap.fromTo(
            select('.landing-step-track span'),
            { scaleX: 0 },
            {
              scaleX: 1,
              ease: 'none',
              transformOrigin: 'left',
              scrollTrigger: {
                trigger: select('.landing-steps')[0],
                start: 'top 85%',
                end: 'bottom 50%',
                scrub: 0.5,
              },
            },
          );
          gsap.to(select('.landing-scroll-progress'), {
            scaleX: 1,
            ease: 'none',
            transformOrigin: 'left',
            scrollTrigger: {
              trigger: element,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
            },
          });
          return () => document.removeEventListener('visibilitychange', syncPlayback);
        },
        element,
      );
      media.add(
        '(min-width: 861px) and (prefers-reduced-motion: no-preference)',
        () => {
          gsap.to('.landing-hero-client', {
            y: -65,
            rotation: -3,
            ease: 'none',
            scrollTrigger: {
              trigger: '.landing-hero',
              start: 'top top',
              end: 'bottom top',
              scrub: 0.8,
            },
          });
          gsap.to('.landing-hero-agenda', {
            y: 40,
            rotation: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: '.landing-hero',
              start: 'top top',
              end: 'bottom top',
              scrub: 0.8,
            },
          });
        },
        element,
      );
      const refresh = () => ScrollTrigger.refresh();
      element.addEventListener('load', refresh, true);
      element.addEventListener('toggle', refresh, true);
      void document.fonts.ready.then(() => {
        if (!disposed) refresh();
      });
      cleanup = () => {
        element.removeEventListener('load', refresh, true);
        element.removeEventListener('toggle', refresh, true);
        media.revert();
      };
    }
    // Keep the complete landing usable if the optional motion chunk fails to load.
    void setup().catch(() => cleanup?.());
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [root, enabled]);
}
