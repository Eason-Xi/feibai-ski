import { makeCourse } from '../../src/core/course.js';
for (const id of ['chenguang','lindao','yechang']) { const c = makeCourse(id); console.log('\n##', id, 'len', c.length);
  console.log('gates', c.gates.map((g) => `${g.d.toFixed(0)}(${g.x.toFixed(1)},cx${c.cx(g.d).toFixed(1)})`).join(' '));
  console.log('kick', c.kickers.map((k) => `d${k.d.toFixed(0)} x${k.x.toFixed(1)} cx${c.cx(k.d).toFixed(1)} h${k.h.toFixed(2)} line${c.lineX(k.d).toFixed(1)}`).join(' | '));
  console.log('inner', c.obstacles.filter((o) => (o.type === 'tree' || o.type === 'rock') && Math.abs(o.x - c.cx(o.d)) < c.halfW(o.d)).map((o) => `${o.type}@${o.d.toFixed(0)} dx${(o.x - c.lineX(o.d)).toFixed(1)} s${o.s.toFixed(2)} r${o.r.toFixed(2)}`).join(' | ')); }
