import {useLayoutEffect, useRef, useState} from 'react';
import {quantityDisplay} from './quantity';
import {calendarRange, dateLabel, dayNumber, projectPeriod, weekday} from './timeline-dates';
import './timeline.css';

type ScheduledProject = {
  id: number; name: string; executors: string; total_count: string; status: string;
  progress_task_count: number; start_date: string; final_date: string; can_see_final: boolean;
};
const dayWidth = 48;

export default function Timeline({projects, today}: {projects: ScheduledProject[]; today: string}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLElement>(null);
  const now = dayNumber(today)!;
  const rows = projects.map(project => ({project, period: projectPeriod(project)}));
  const {first, last} = calendarRange(rows.map(row => row.period), now);
  const [left, setLeft] = useState(now);
  const [width, setWidth] = useState(1920);
  const current = useRef(now);

  function readPosition() {
    const box = scrollRef.current!;
    current.current = first + Math.floor((Math.max(0, box.scrollLeft) + 0.5) / dayWidth);
    setLeft(current.current);
  }
  function go(day: number) {
    const box = scrollRef.current!;
    box.scrollLeft = (day - first) * dayWidth;
    readPosition();
  }
  // Preserve the date during automatic refreshes, even when the earliest project changes.
  useLayoutEffect(() => {
    const box = scrollRef.current!;
    const measure = () => {
      setWidth(box.clientWidth - nameRef.current!.offsetWidth);
      readPosition();
    };
    go(current.current);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [first, last]);

  // Only render headers near the viewport. Each project needs just one timeline track.
  const visible = Math.max(1, Math.ceil(width / dayWidth));
  const begin = Math.max(first, left - 10);
  const dates = Array.from({length: Math.min(last, left + visible + 10) - begin + 1}, (_, i) => begin + i);
  const trackWidth = (last - first + 1) * dayWidth;
  const trackStyle = {
    width: trackWidth,
    backgroundPositionX: `${-(weekday(first) + 6) % 7 * dayWidth}px, 0px`,
  };
  const todayMark = <i className="today-column" style={{left: (now - first) * dayWidth}}/>;
  const latest = last + 1 - visible;
  return <section className="timeline">
    <div className="timeline-top">
      <div><b>团队总排期</b><small>左右滑动查看日期，点击项目名称定位排期</small></div>
      <div className="timeline-legend"><span>进行中</span><span>待开始</span><span>加急</span></div>
    </div>
    <div className="timeline-scroll-tools">
      <label>起始日期 <input type="date" value={dateLabel(left)} min={dateLabel(first)} max={dateLabel(latest)}
        onChange={event => { const day = dayNumber(event.target.value); if (day !== null) go(day); }}/></label>
      <button type="button" disabled={left <= first} onClick={() => go(left - 7)}>← 上一周</button>
      <button type="button" className="jump-today" onClick={() => go(now)}>今天</button>
      <button type="button" disabled={left >= latest} onClick={() => go(left + 7)}>下一周 →</button>
    </div>
    <div className="gantt-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label="项目时间排期，可左右滚动" onScroll={readPosition}>
      <div className="gantt-head">
        <b ref={nameRef}>项目 / 执行人</b>
        <div className="calendar-track" style={trackStyle}>
          {todayMark}
          {dates.map(day => {
            const date = dateLabel(day);
            return <time key={day} dateTime={date} title={date} aria-current={day===now?'date':undefined}
              style={{left: (day - first) * dayWidth}}>
              {date.slice(5).replace('-', '/')}<small>{day === now ? '今天' : '日一二三四五六'[weekday(day)]}</small>
            </time>;
          })}
        </div>
      </div>
      {rows.map(({project: p, period}) => {
        const name = <><b>{p.name}{p.progress_task_count === 0 ? ' · 未拆分任务' : ''}</b>
          <small>{p.executors || '未分配'} · {quantityDisplay(p.total_count)}</small></>;
        const {start, end, note} = period;
        const interval = start === undefined ? '' : dateLabel(start) + (end !== start ? ' 至 ' + dateLabel(end) : '') + (note ? ' · ' + note : '');
        return <div key={p.id} className={'gantt-row ' + (p.progress_task_count === 0 ? 'project-unsplit' : '')}>
          {start === undefined ? <div className="gantt-name" title={p.name}>{name}</div> :
            <button type="button" className="gantt-name" onClick={() => go(start)} title={p.name + ' · ' + interval}>{name}</button>}
          <div className="calendar-track" style={trackStyle}>
            {todayMark}
            {start === undefined ? <span className="calendar-note">{note}</span> :
              <div className={'gantt-bar ' + p.status} title={interval} aria-label={interval + ' ' + p.status}
                style={{left: (start - first) * dayWidth + 3, width: (end - start + 1) * dayWidth - 6}}>
                <span>{p.status}</span>
              </div>}
          </div>
        </div>;
      })}
    </div>
    <p className="timeline-empty">{rows.length ? '排期重叠时，请核对执行人是否重复。红色表示加急项目。' : '暂无符合条件的未完成项目'}</p>
  </section>;
}
