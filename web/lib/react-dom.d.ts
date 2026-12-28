// The one function used from react-dom (components/NodeBadges.tsx), typed here instead of adding @types/react-dom.
declare module 'react-dom' {
  export function createPortal(children: import('react').ReactNode, container: Element): import('react').ReactPortal
}
