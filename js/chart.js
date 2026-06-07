// ──────────────────────────────────────────
//  INTERACTIVE CHART ENGINE (Canvas, pan + zoom)
// ──────────────────────────────────────────

class ProbChart {
  constructor(canvasId, options={}) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.options = Object.assign({
      padding: { top:40, right:30, bottom:55, left:65 },
      gridLines: 8,
      animDuration: 400,
    }, options);

    // View state
    this.viewXMin = -5; this.viewXMax = 5;
    this.viewYMin = 0; this.viewYMax = 1;

    // Drag state
    this.isDragging = false;
    this.lastMouse = null;
    this.tooltip = null;

    // Data
    this.series = [];      // [{points, color, fill, fillColor, label}]
    this.shadeRegion = null;  // {xMin, xMax, color}
    this.histBins = null;

    this._initInteraction();
    this._initResize();
    this._render();
  }

  // ─── Public API ───

  setSeries(seriesArr) {
    this.series = seriesArr;
  }

  setShade(xMin, xMax, color='rgba(79,142,247,0.25)') {
    this.shadeRegion = { xMin, xMax, color };
  }

  clearShade() { this.shadeRegion = null; }

  setHistogram(bins, color='rgba(126,184,247,0.3)', strokeColor='rgba(126,184,247,0.6)') {
    this.histBins = { bins, color, strokeColor };
  }

  clearHistogram() { this.histBins = null; }

  setView(xMin, xMax, yMin, yMax) {
    this.viewXMin=xMin; this.viewXMax=xMax;
    this.viewYMin=yMin; this.viewYMax=yMax;
    this._render();
  }

  autoView() {
    // Auto-fit from series
    let xMn=Infinity,xMx=-Infinity,yMx=0;
    for(const s of this.series) {
      for(const p of s.points) {
        if(p.x<xMn) xMn=p.x; if(p.x>xMx) xMx=p.x;
        if(p.y>yMx) yMx=p.y;
      }
    }
    if(this.histBins) {
      for(const b of this.histBins.bins) {
        if(b.lo<xMn) xMn=b.lo; if(b.hi>xMx) xMx=b.hi;
        if(b.density>yMx) yMx=b.density;
      }
    }
    if(!isFinite(xMn)) return;
    const padX=(xMx-xMn)*0.05||0.5;
    const padY=yMx*0.15||0.1;
    this.viewXMin=xMn-padX; this.viewXMax=xMx+padX;
    this.viewYMin=0; this.viewYMax=yMx+padY;
    this._render();
  }

  render() { this._render(); }

  // ─── Coordinate transforms ───

  _toCanvasX(x) {
    const p=this.options.padding;
    const w=this.canvas.width-p.left-p.right;
    return p.left + (x-this.viewXMin)/(this.viewXMax-this.viewXMin)*w;
  }

  _toCanvasY(y) {
    const p=this.options.padding;
    const h=this.canvas.height-p.top-p.bottom;
    return p.top + (1-(y-this.viewYMin)/(this.viewYMax-this.viewYMin))*h;
  }

  _fromCanvas(cx, cy) {
    const p=this.options.padding;
    const w=this.canvas.width-p.left-p.right;
    const h=this.canvas.height-p.top-p.bottom;
    return {
      x: this.viewXMin+(cx-p.left)/w*(this.viewXMax-this.viewXMin),
      y: this.viewYMin+(1-(cy-p.top)/h)*(this.viewYMax-this.viewYMin)
    };
  }

  // ─── Render ───

  _render() {
    const canvas=this.canvas, ctx=this.ctx;
    canvas.width=canvas.offsetWidth||700;
    canvas.height=canvas.offsetHeight||380;
    ctx.clearRect(0,0,canvas.width,canvas.height);

    this._drawBackground();
    this._drawGrid();
    if(this.shadeRegion) this._drawShade();
    if(this.histBins) this._drawHistogram();
    this._drawAxes();
    this._drawSeries();
    this._drawLegend();
  }

  _drawBackground() {
    const ctx=this.ctx, c=this.canvas;
    ctx.fillStyle='#111520';
    ctx.fillRect(0,0,c.width,c.height);
  }

  _drawGrid() {
    const ctx=this.ctx, p=this.options.padding, c=this.canvas;
    const W=c.width-p.left-p.right, H=c.height-p.top-p.bottom;
    ctx.strokeStyle='rgba(42,53,80,0.7)';
    ctx.lineWidth=1;

    // Vertical grid
    const xTicks=this._niceTicksX(6);
    for(const v of xTicks) {
      const cx=this._toCanvasX(v);
      if(cx<p.left||cx>p.left+W) continue;
      ctx.beginPath(); ctx.moveTo(cx,p.top); ctx.lineTo(cx,p.top+H);
      ctx.stroke();
    }

    // Horizontal grid
    const yTicks=this._niceTicksY(5);
    for(const v of yTicks) {
      const cy=this._toCanvasY(v);
      if(cy<p.top||cy>p.top+H) continue;
      ctx.beginPath(); ctx.moveTo(p.left,cy); ctx.lineTo(p.left+W,cy);
      ctx.stroke();
    }
  }

  _drawShade() {
    const ctx=this.ctx, s=this.shadeRegion, p=this.options.padding, c=this.canvas;
    const x1=Math.max(this._toCanvasX(s.xMin), p.left);
    const x2=Math.min(this._toCanvasX(s.xMax), p.left+c.width-p.left-p.right);
    const yBot=this._toCanvasY(this.viewYMin);
    const yTop=p.top;

    // Fill under curve(s) in shade region
    for(const ser of this.series) {
      if(!ser.points||ser.points.length===0) continue;
      const pts=ser.points.filter(pt=>pt.x>=s.xMin-0.01&&pt.x<=s.xMax+0.01);
      if(pts.length<2) continue;

      ctx.beginPath();
      ctx.moveTo(this._toCanvasX(pts[0].x), this._toCanvasY(0));
      for(const pt of pts) ctx.lineTo(this._toCanvasX(pt.x), this._toCanvasY(pt.y));
      ctx.lineTo(this._toCanvasX(pts[pts.length-1].x), this._toCanvasY(0));
      ctx.closePath();
      ctx.fillStyle=s.color;
      ctx.fill();
    }
  }

  _drawHistogram() {
    const ctx=this.ctx, h=this.histBins, p=this.options.padding;
    for(const bin of h.bins) {
      const x1=this._toCanvasX(bin.lo);
      const x2=this._toCanvasX(bin.hi);
      const y=this._toCanvasY(bin.density);
      const yBot=this._toCanvasY(0);
      ctx.fillStyle=h.color;
      ctx.fillRect(x1, y, x2-x1, yBot-y);
      ctx.strokeStyle=h.strokeColor;
      ctx.lineWidth=1;
      ctx.strokeRect(x1, y, x2-x1, yBot-y);
    }
  }

  _drawAxes() {
    const ctx=this.ctx, p=this.options.padding, c=this.canvas;
    const W=c.width-p.left-p.right, H=c.height-p.top-p.bottom;

    ctx.strokeStyle='rgba(100,116,139,0.8)';
    ctx.lineWidth=1;

    // X axis
    ctx.beginPath();
    ctx.moveTo(p.left, p.top+H);
    ctx.lineTo(p.left+W, p.top+H);
    ctx.stroke();

    // Y axis
    ctx.beginPath();
    ctx.moveTo(p.left, p.top);
    ctx.lineTo(p.left, p.top+H);
    ctx.stroke();

    // Tick labels
    ctx.fillStyle='rgba(148,163,184,0.9)';
    ctx.font='11px "Space Mono", monospace';
    ctx.textAlign='center';

    const xTicks=this._niceTicksX(6);
    for(const v of xTicks) {
      const cx=this._toCanvasX(v);
      if(cx<p.left-2||cx>p.left+W+2) continue;
      ctx.fillText(this._fmt(v), cx, p.top+H+18);
    }

    ctx.textAlign='right';
    const yTicks=this._niceTicksY(5);
    for(const v of yTicks) {
      const cy=this._toCanvasY(v);
      if(cy<p.top-2||cy>p.top+H+2) continue;
      ctx.fillText(this._fmt(v), p.left-8, cy+4);
    }

    // Axis labels
    ctx.fillStyle='rgba(148,163,184,0.6)';
    ctx.font='11px "DM Sans", sans-serif';
    ctx.textAlign='center';
    ctx.fillText('x', p.left+W/2, p.top+H+38);
    ctx.save();
    ctx.translate(14, p.top+H/2);
    ctx.rotate(-Math.PI/2);
    ctx.fillText('f(x)', 0, 0);
    ctx.restore();
  }

  _drawSeries() {
    const ctx=this.ctx, p=this.options.padding, c=this.canvas;
    for(const ser of this.series) {
      if(!ser.points||ser.points.length===0) continue;
      const pts=ser.points;

      if(ser.fill) {
        ctx.beginPath();
        ctx.moveTo(this._toCanvasX(pts[0].x), this._toCanvasY(0));
        for(const pt of pts) ctx.lineTo(this._toCanvasX(pt.x), this._toCanvasY(pt.y));
        ctx.lineTo(this._toCanvasX(pts[pts.length-1].x), this._toCanvasY(0));
        ctx.closePath();
        ctx.fillStyle=ser.fillColor||'rgba(79,142,247,0.1)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.moveTo(this._toCanvasX(pts[0].x), this._toCanvasY(pts[0].y));
      for(let i=1;i<pts.length;i++) {
        ctx.lineTo(this._toCanvasX(pts[i].x), this._toCanvasY(pts[i].y));
      }
      ctx.strokeStyle=ser.color||'#4f8ef7';
      ctx.lineWidth=ser.lineWidth||2.5;
      ctx.lineJoin='round';
      ctx.setLineDash(ser.dash||[]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  _drawLegend() {
    const ctx=this.ctx, p=this.options.padding;
    const legend=this.series.filter(s=>s.label);
    if(!legend.length) return;
    let lx=p.left+10, ly=p.top+10;
    ctx.font='11px "DM Sans", sans-serif';
    for(const s of legend) {
      ctx.fillStyle=s.color||'#4f8ef7';
      ctx.fillRect(lx,ly,14,3);
      ctx.fillStyle='rgba(148,163,184,0.9)';
      ctx.textAlign='left';
      ctx.fillText(s.label, lx+18, ly+5);
      lx+=ctx.measureText(s.label).width+40;
    }
  }

  // ─── Interaction ───

  _initInteraction() {
    const c=this.canvas;

    c.addEventListener('mousedown', e=>{
      this.isDragging=true;
      this.lastMouse=this._getPos(e);
      c.style.cursor='grabbing';
    });

    c.addEventListener('mousemove', e=>{
      const pos=this._getPos(e);
      if(this.isDragging && this.lastMouse) {
        const dx=pos.x-this.lastMouse.x;
        const dy=pos.y-this.lastMouse.y;
        this._pan(dx,dy);
        this.lastMouse=pos;
      } else {
        this._showTooltip(e);
      }
    });

    c.addEventListener('mouseup', ()=>{
      this.isDragging=false;
      c.style.cursor='crosshair';
    });

    c.addEventListener('mouseleave', ()=>{
      this.isDragging=false;
      this._hideTooltip();
    });

    c.addEventListener('wheel', e=>{
      e.preventDefault();
      const pos=this._fromCanvas(...this._getXY(e));
      const factor=e.deltaY>0?1.15:0.87;
      this._zoomAround(pos.x, pos.y, factor);
    }, {passive:false});

    // Touch support
    let lastTouchDist=null;
    c.addEventListener('touchstart', e=>{
      if(e.touches.length===1) {
        this.isDragging=true;
        this.lastMouse=this._getTouchPos(e.touches[0]);
      }
    });
    c.addEventListener('touchmove', e=>{
      e.preventDefault();
      if(e.touches.length===1 && this.isDragging) {
        const pos=this._getTouchPos(e.touches[0]);
        const dx=pos.x-this.lastMouse.x;
        const dy=pos.y-this.lastMouse.y;
        this._pan(dx,dy);
        this.lastMouse=pos;
      } else if(e.touches.length===2) {
        const dx=e.touches[0].clientX-e.touches[1].clientX;
        const dy=e.touches[0].clientY-e.touches[1].clientY;
        const dist=Math.sqrt(dx*dx+dy*dy);
        if(lastTouchDist) {
          const factor=lastTouchDist/dist;
          const mx=(e.touches[0].clientX+e.touches[1].clientX)/2;
          const my=(e.touches[0].clientY+e.touches[1].clientY)/2;
          const p=this._fromCanvas(mx,my);
          this._zoomAround(p.x,p.y,factor);
        }
        lastTouchDist=dist;
      }
    },{passive:false});
    c.addEventListener('touchend', ()=>{ this.isDragging=false; lastTouchDist=null; });

    c.style.cursor='crosshair';
  }

  _pan(dx, dy) {
    const p=this.options.padding, c=this.canvas;
    const W=c.width-p.left-p.right, H=c.height-p.top-p.bottom;
    const rx=(this.viewXMax-this.viewXMin)/W;
    const ry=(this.viewYMax-this.viewYMin)/H;
    this.viewXMin-=dx*rx; this.viewXMax-=dx*rx;
    this.viewYMin+=dy*ry; this.viewYMax+=dy*ry;
    this._render();
  }

  _zoomAround(cx, cy, factor) {
    this.viewXMin=cx+(this.viewXMin-cx)*factor;
    this.viewXMax=cx+(this.viewXMax-cx)*factor;
    this.viewYMin=cy+(this.viewYMin-cy)*factor;
    this.viewYMax=cy+(this.viewYMax-cy)*factor;
    this._render();
  }

  _showTooltip(e) {
    const pos=this._fromCanvas(...this._getXY(e));
    // Find nearest series value
    for(const ser of this.series) {
      if(!ser.points||!ser.points.length) continue;
      const near=ser.points.reduce((a,b)=>Math.abs(b.x-pos.x)<Math.abs(a.x-pos.x)?b:a);
      if(Math.abs(near.x-pos.x)<(this.viewXMax-this.viewXMin)*0.05) {
        this._renderTooltip(e, `x = ${near.x.toFixed(3)}\nf(x) = ${near.y.toFixed(5)}`);
        return;
      }
    }
    this._hideTooltip();
  }

  _renderTooltip(e, text) {
    let tt=document.getElementById('chart-tooltip-global');
    if(!tt) {
      tt=document.createElement('div');
      tt.id='chart-tooltip-global';
      tt.className='tooltip-custom';
      document.body.appendChild(tt);
    }
    tt.innerHTML=text.replace('\n','<br>');
    tt.style.left=(e.pageX+14)+'px';
    tt.style.top=(e.pageY-28)+'px';
    tt.style.display='block';
  }

  _hideTooltip() {
    const tt=document.getElementById('chart-tooltip-global');
    if(tt) tt.style.display='none';
  }

  _getPos(e) {
    const r=this.canvas.getBoundingClientRect();
    return {x:e.clientX-r.left, y:e.clientY-r.top};
  }

  _getXY(e) {
    const r=this.canvas.getBoundingClientRect();
    return [e.clientX-r.left, e.clientY-r.top];
  }

  _getTouchPos(t) {
    const r=this.canvas.getBoundingClientRect();
    return {x:t.clientX-r.left, y:t.clientY-r.top};
  }

  _initResize() {
    window.addEventListener('resize', ()=>this._render());
  }

  // ─── Tick helpers ───
  _niceTicksX(count=6) { return this._niceTicks(this.viewXMin, this.viewXMax, count); }
  _niceTicksY(count=5) { return this._niceTicks(this.viewYMin, this.viewYMax, count); }

  _niceTicks(lo, hi, count) {
    const range=hi-lo;
    const step=this._niceStep(range/count);
    const start=Math.ceil(lo/step)*step;
    const ticks=[];
    for(let v=start; v<=hi+step*0.01; v+=step) {
      ticks.push(parseFloat(v.toPrecision(8)));
    }
    return ticks;
  }

  _niceStep(rough) {
    const exp=Math.floor(Math.log10(rough));
    const frac=rough/10**exp;
    let nice;
    if(frac<1.5) nice=1;
    else if(frac<3) nice=2;
    else if(frac<7) nice=5;
    else nice=10;
    return nice*10**exp;
  }

  _fmt(v) {
    if(Math.abs(v)>=1e4||( Math.abs(v)<0.001&&v!==0)) return v.toExponential(1);
    return parseFloat(v.toPrecision(5)).toString();
  }

  // ─── Sample PDF ───
  static samplePDF(fn, xMin, xMax, n=600) {
    const pts=[];
    for(let i=0;i<=n;i++){
      const x=xMin+i*(xMax-xMin)/n;
      pts.push({x, y:fn(x)});
    }
    return pts;
  }

  // Reset zoom
  resetZoom(xMin, xMax, yMin, yMax) {
    this.viewXMin=xMin; this.viewXMax=xMax;
    this.viewYMin=yMin; this.viewYMax=yMax;
    this._render();
  }
}
