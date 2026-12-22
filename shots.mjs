// Pictures of the built game at desktop and phone sizes: npx vite build && node shots.mjs [names]
import { preview } from 'vite'
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright'), out = process.env.OUT ?? '/tmp/shots', only = process.argv.slice(2)
const srv = await preview({ preview: { port: 0 } }), url = srv.resolvedUrls.local[0] + '?debug'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const SIZES = { desk: { viewport: { width: 1280, height: 720 } }, tall: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, side: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } }
const run = n => `for(let i=0;i<${n};i++)game.step(1/30);game.draw()`, cam = (x, z, yaw, pitch, dist) => `Object.assign(game.view,{x:${x},z:${z},yaw:${yaw},pitch:${pitch},dist:${dist}});Object.assign(game.now,game.view);`
const SHOTS = {
  title: ['desk', run(90)], titletall: ['tall', run(40)],
  play: ['desk', `game.act.play();${cam(0, 26, .35, .52, 118)}` + run(60)],
  close: ['desk', `game.act.play();game.ui.hint=0;${cam(-13, 24, .6, .35, 34)}` + run(60)],
  top: ['desk', `game.act.play();game.ui.hint=0;${cam(-6, 40, .5, .75, 45)}` + run(300)],
  surf: ['desk', `game.act.play();game.ui.hint=0;game.sim.sea.t=300;${cam(0, -60, .5, .35, 150)}` + run(400)],
  grain: ['desk', `game.act.play();game.ui.hint=0;${cam(6, 14, .3, .4, 10)}` + run(30)],
  wide: ['desk', `game.act.play();game.ui.hint=0;${cam(0, 0, .5, .75, 330)}` + run(60)],
  shore: ['desk', `game.act.play();game.ui.hint=0;${cam(20, -40, .9, .3, 70)}` + run(150)],
  back: ['desk', `game.act.play();game.ui.hint=0;game.day=600;${cam(0, 20, 2.7, .3, 120)}` + run(60)],
  night: ['desk', `game.act.play();game.ui.hint=0;game.day=330;${cam(0, 26, .3, .4, 100)}` + run(30)],
  menu: ['desk', `game.act.play();game.ui.hint=0;game.act.menu();` + run(20)],
  lagoon: ['desk', `game.act.play();game.ui.hint=0;game.act.free();game.open(1);${cam(0, 0, .3, .8, 260)}` + run(200)],
  island: ['desk', `game.act.play();game.ui.hint=0;game.act.free();game.open(2);${cam(0, 0, .3, .8, 300)}` + run(200)],
  delta: ['desk', `game.act.play();game.ui.hint=0;game.act.free();game.open(3);${cam(0, 0, .3, .8, 280)}` + run(500)],
  decor: ['desk', `game.act.play();game.ui.hint=0;game.act.free();game.act.tool(8);{let i=0;for(const k in game.props.KINDS)game.props.world.placed.push({k,x:-52+(i++%7)*17,z:58+(i>7?18:0),r:.4})};${cam(0, 62, .1, .45, 88)}` + run(40)],
  tall: ['tall', `game.act.play();` + run(40)], tallmenu: ['tall', `game.act.play();game.ui.hint=0;game.act.menu();` + run(10)], talldecor: ['tall', `game.act.play();game.ui.hint=0;game.act.tool(8);` + run(10)],
  sidedecor: ['side', `game.act.play();game.ui.hint=0;game.act.tool(8);` + run(10)],
  side: ['side', `game.act.play();` + run(40)], sidemenu: ['side', `game.act.play();game.act.menu();` + run(10)],
}
const jobs = Object.entries(SHOTS).filter(([n]) => !only.length || only.includes(n))
await Promise.all([0, 1, 2].map(async () => {
  for (let j; j = jobs.shift();) {
    const [name, [size, code]] = j, c = await b.newContext(SIZES[size]), p = await c.newPage()
    p.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|fallback/i.test(m.text()) && console.log(name, m.text().slice(0, 1500))); p.on('pageerror', e => console.log(name, 'ERROR', e.stack.slice(0, 600)))
    await p.addInitScript(() => { window.requestAnimationFrame = () => 1; Math.random = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(7) })
    await p.goto(url); await p.waitForFunction('window.game'); await p.evaluate(code); await p.screenshot({ path: `${out}/${name}.png` }); await c.close()
  }
}))
await b.close(); process.exit()
