import { MoonStar, X } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import * as act from '@/app/actions';
import { appName, runCommand } from '@/app/commands';
import { useLocale, useNow } from '@/app/hooks';
import { useSystem } from '@/app/systemStore';
import type { SystemNotification } from '@/app/systemTypes';
import { Button, Empty, IconButton, Toggle } from '@/components/ui';
import { relativeTime } from '@/services/format';
import { MiniCalendar } from './MiniCalendar';
import { Panel } from './Panel';
import { SourceIcon } from './Toasts';

function Body() {
  const list = useSystem((s) => s.notifications), focus = useSystem((s) => s.device.focusMode), now = useNow(), locale = useLocale();
  useEffect(() => { const t = setTimeout(act.markNotificationsRead, 900); return () => { clearTimeout(t); act.markNotificationsRead(); }; }, []);
  const groups = useMemo(() => { const m = new Map<SystemNotification['source'], SystemNotification[]>(); for (const n of list) m.set(n.source, [...(m.get(n.source) ?? []), n]); return [...m]; }, [list]);
  return <>
    <div className="nc-date"><h2>{now.toLocaleDateString(locale, { weekday: 'long' })}</h2><p>{now.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
    <div className="nc-list scroll">
      <div className="head-row"><h3>Notifications</h3>{list.length > 0 && <Button variant="ghost" onClick={act.clearNotifications}>Clear all</Button>}</div>
      {!list.length && <Empty art="bell" title="All caught up">New activity from your apps lands here.</Empty>}
      {groups.map(([src, items]) => <section key={src} aria-label={appName(src)}>
        <h4><SourceIcon source={src} size={16} />{appName(src)}{items.length > 1 && <span className="count">{items.length}</span>}</h4>
        {items.map((n) => <article key={n.id} className="nc-item" data-unread={!n.read || undefined}><div className="grow"><strong>{n.title}</strong><p>{n.body}</p><span className="row"><small>{relativeTime(n.time, now.getTime())}</small>{n.action && <button type="button" className="link" onClick={() => { act.closePanel(); runCommand(n.action!.command); }}>{n.action.label}</button>}</span></div><IconButton small label={`Dismiss ${n.title}`} onClick={() => act.dismissNotification(n.id)}><X size={14} /></IconButton></article>)}
      </section>)}
    </div>
    <div className="nc-focus"><MoonStar size={17} /><span className="grow">Focus mode<small>{focus ? 'Toasts are silenced and collect here' : 'Notifications appear as they arrive'}</small></span><Toggle label="Focus mode" checked={focus} onChange={act.setFocusMode} /></div>
    <MiniCalendar />
  </>;
}
export const NotificationCenter = () => <Panel id="notifications" label="Notification center" className="panel-nc">{() => <Body />}</Panel>;
