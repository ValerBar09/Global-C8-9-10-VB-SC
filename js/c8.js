// ──────────────────────────────────────────
//  C8 — SIMULATION MODE
// ──────────────────────────────────────────

const C8 = (() => {
  let chart = null;
  let currentDist = 'normal';
  let probType = 'between'; // below | above | between
  let defaultViews = {};

  // ─── Colour palette for each dist ───
  const colors = {
    normal:    { line:'#4f8ef7', fill:'rgba(79,142,247,0.10)', shade:'rgba(79,142,247,0.30)' },
    uniform:   { line:'#34d399', fill:'rgba(52,211,153,0.10)', shade:'rgba(52,211,153,0.30)' },
    triangular:{ line:'#fb923c', fill:'rgba(251,146,60,0.10)',  shade:'rgba(251,146,60,0.30)'  },
    linear:    { line:'#a78bfa', fill:'rgba(167,139,250,0.10)', shade:'rgba(167,139,250,0.30)' },
    piecewise: { line:'#f87171', fill:'rgba(248,113,113,0.10)', shade:'rgba(248,113,113,0.30)' },
  };

  function init() {
    chart = new ProbChart('c8-canvas');

    // Distribution selector
    document.querySelectorAll('.dist-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        document.querySelectorAll('.dist-btn').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        currentDist = btn.dataset.dist;
        showPanel(currentDist);
        updateChart();
      });
    });

    // Prob type buttons
    document.querySelectorAll('.prob-type-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        document.querySelectorAll('.prob-type-btn').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        probType = btn.dataset.type;
        updateBoundsUI();
        updateChart();
      });
    });

    // Reset zoom button
    document.getElementById('c8-reset-zoom')?.addEventListener('click', resetZoom);
    document.getElementById('c8-fit-btn')?.addEventListener('click', ()=>chart.autoView());

    // Live inputs
    document.querySelectorAll('#c8-section input, #c8-section select').forEach(el=>{
      el.addEventListener('input', updateChart);
      el.addEventListener('change', updateChart);
    });

    showPanel('normal');
    updateChart();
  }

  function showPanel(dist) {
    document.querySelectorAll('.dist-panel').forEach(p=>p.style.display='none');
    const panel = document.getElementById(`panel-${dist}`);
    if(panel) panel.style.display='block';
  }

  function updateBoundsUI() {
    const below = document.getElementById('prob-below-row');
    const above = document.getElementById('prob-above-row');
    const between = document.getElementById('prob-between-row');
    if(below) below.style.display = probType==='below' ? 'block':'none';
    if(above) above.style.display = probType==='above' ? 'block':'none';
    if(between) between.style.display = probType==='between' ? 'flex':'none';
  }

  function getV(id, def=0) {
    const el=document.getElementById(id);
    const v=parseFloat(el?.value);
    return isNaN(v)?def:v;
  }

  function getS(id) {
    const el=document.getElementById(id);
    return el?.value;
  }

  function updateChart() {
    if(!chart) return;
    const col = colors[currentDist]||colors.normal;

    let pdfFn, xMin, xMax, params;

    // ─── Build PDF function ───
    switch(currentDist) {
      case 'normal': {
        const mu=getV('n-mu',0), sigma=Math.max(0.01,getV('n-sigma',1));
        pdfFn = x=>ProbMath.normalPDF(x,mu,sigma);
        xMin=mu-4*sigma; xMax=mu+4*sigma;
        params={mu,sigma};
        break;
      }
      case 'uniform': {
        const a=getV('u-a',0), b=getV('u-b',1);
        if(b<=a){ showError('b must be > a'); return; }
        pdfFn = x=>ProbMath.uniformPDF(x,a,b);
        xMin=a-(b-a)*0.3; xMax=b+(b-a)*0.3;
        params={a,b};
        break;
      }
      case 'triangular': {
        const a=getV('t-a',0), b=getV('t-b',4), c=getV('t-c',2);
        if(b<=a||c<a||c>b){ showError('Need a ≤ c ≤ b'); return; }
        pdfFn = x=>ProbMath.triangularPDF(x,a,b,c);
        xMin=a-(b-a)*0.2; xMax=b+(b-a)*0.2;
        params={a,b,c};
        break;
      }
      case 'linear': {
        const a=getV('l-a',0), b=getV('l-b',2);
        if(b<=a){ showError('b must be > a'); return; }
        const dir=getS('l-dir')==='inc';
        pdfFn = x=>ProbMath.linearPDF(x,a,b,dir);
        xMin=a-(b-a)*0.2; xMax=b+(b-a)*0.2;
        params={a,b,dir};
        break;
      }
      case 'piecewise': {
        const pieces=getPieces();
        if(!pieces||!pieces.length){ showError('Add at least one piece'); return; }
        pdfFn = x=>ProbMath.piecewisePDF(x,pieces);
        xMin=Math.min(...pieces.map(p=>p.a));
        xMax=Math.max(...pieces.map(p=>p.b));
        const pad=(xMax-xMin)*0.2;
        xMin-=pad; xMax+=pad;
        params={pieces};
        break;
      }
    }

    // ─── Sample curve ───
    const pts = ProbChart.samplePDF(pdfFn, xMin, xMax, 700);
    const yMax = Math.max(...pts.map(p=>p.y))*1.2||1;

    chart.setSeries([{
      points: pts,
      color: col.line,
      fill: true,
      fillColor: col.fill,
      label: currentDist.charAt(0).toUpperCase()+currentDist.slice(1)+' PDF',
      lineWidth: 2.5
    }]);

    // ─── Probability shading ───
    let prob=0, lo, hi;
    const domainMin=xMin+(xMax-xMin)*0.05;
    const domainMax=xMax-(xMax-xMin)*0.05;

    if(probType==='below') {
      hi = getV('prob-hi', (xMax+xMin)/2);
      lo = xMin;
      prob = calcProb(currentDist, params, lo, hi);
      chart.setShade(Math.max(lo,xMin-1), hi, col.shade);
      updateResultLabel(`P(X < ${hi.toFixed(3)})`);
    } else if(probType==='above') {
      lo = getV('prob-lo', (xMax+xMin)/2);
      hi = xMax;
      prob = calcProb(currentDist, params, lo, hi);
      chart.setShade(lo, Math.min(hi,xMax+1), col.shade);
      updateResultLabel(`P(X > ${lo.toFixed(3)})`);
    } else {
      lo = getV('prob-lo', xMin+(xMax-xMin)*0.3);
      hi = getV('prob-hi', xMin+(xMax-xMin)*0.7);
      if(lo>hi){[lo,hi]=[hi,lo];}
      prob = calcProb(currentDist, params, lo, hi);
      chart.setShade(lo, hi, col.shade);
      updateResultLabel(`P(${lo.toFixed(3)} < X < ${hi.toFixed(3)})`);
    }

    chart.setView(xMin, xMax, 0, yMax);
    chart.render();

    // Show result
    const pEl=document.getElementById('prob-result-val');
    if(pEl) pEl.textContent=(prob*100).toFixed(4)+'%';
    const pEl2=document.getElementById('prob-result-dec');
    if(pEl2) pEl2.textContent=prob.toFixed(6);

    clearError();
  }

  function calcProb(dist, params, lo, hi) {
    switch(dist) {
      case 'normal':
        return ProbMath.normalProbBetween(lo, hi, params.mu, params.sigma);
      case 'uniform':
        return ProbMath.uniformProb(params.a, params.b, lo, hi);
      case 'triangular':
        return ProbMath.triangularProbBetween(lo, hi, params.a, params.b, params.c);
      case 'linear':
        return ProbMath.linearProbBetween(lo, hi, params.a, params.b, params.dir);
      case 'piecewise':
        return ProbMath.piecewiseProbBetween(lo, hi, params.pieces);
    }
    return 0;
  }

  function updateResultLabel(label) {
    const el=document.getElementById('prob-result-label');
    if(el) el.textContent=label;
  }

  function resetZoom() {
    if(chart) chart.autoView();
  }

  function showError(msg) {
    const el=document.getElementById('c8-error');
    if(el){ el.textContent=msg; el.style.display='block'; }
  }
  function clearError() {
    const el=document.getElementById('c8-error');
    if(el) el.style.display='none';
  }

  // ─── Piecewise editor ───
  let pieceCount=0;

  function addPiece(a=0, b=1, formula='0.5') {
    pieceCount++;
    const id=`piece-${pieceCount}`;
    const row=document.createElement('div');
    row.className='piece-row'; row.id=id;
    row.innerHTML=`
      <input type="number" placeholder="a" value="${a}" step="0.1" class="piece-a" oninput="C8.updateChart()">
      <input type="number" placeholder="b" value="${b}" step="0.1" class="piece-b" oninput="C8.updateChart()">
      <input type="text"   placeholder="f(x)=..." value="${formula}" class="piece-f" oninput="C8.updateChart()">
      <button class="piece-del" onclick="document.getElementById('${id}').remove(); C8.updateChart()">✕</button>
    `;
    document.getElementById('piece-list').appendChild(row);
    updateChart();
  }

  function getPieces() {
    const rows=document.querySelectorAll('#piece-list .piece-row');
    const pieces=[];
    for(const r of rows) {
      const a=parseFloat(r.querySelector('.piece-a').value);
      const b=parseFloat(r.querySelector('.piece-b').value);
      const formula=r.querySelector('.piece-f').value;
      if(!isNaN(a)&&!isNaN(b)&&b>a&&formula) {
        pieces.push({a,b,formula});
      }
    }
    return pieces;
  }

  return { init, updateChart, addPiece, updateChart };
})();
