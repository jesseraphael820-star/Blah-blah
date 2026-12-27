import type { ReactNode } from 'react';
/** One setting: icon, name, explanation, control. `anchor` lets search scroll to and highlight it. */
export function Row({ anchor, icon, title, detail, children, stack }: { anchor?: string; icon?: ReactNode; title: string; detail?: ReactNode; children?: ReactNode; stack?: boolean }) {
  return <div className="set-row" data-anchor={anchor} data-stack={stack || undefined}>{icon && <span className="set-ic" aria-hidden>{icon}</span>}<div className="grow"><strong>{title}</strong>{detail && <small>{detail}</small>}</div>{children && <div className="set-ctl">{children}</div>}</div>;
}
export const Group = ({ title, children }: { title?: string; children: ReactNode }) => <section className="set-group">{title && <h3>{title}</h3>}<div className="set-card">{children}</div></section>;
