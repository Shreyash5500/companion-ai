/* GlassCard - Framer Motion compatibility fix */
import { MotionProps } from 'framer-motion';

declare global {
  namespace React {
    interface HTMLAttributes<T> extends MotionProps {}
  }
}

export {};
