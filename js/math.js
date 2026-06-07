// ──────────────────────────────────────────
//  PROBABILITY MATH UTILITIES
// ──────────────────────────────────────────

const ProbMath = (() => {

  // ─── Normal ───
  function erf(x) {
    const a1=0.254829592,a2=-0.284496736,a3=1.421413741,a4=-1.453152027,a5=1.061405429,p=0.3275911;
    const sign = x<0?-1:1; x=Math.abs(x);
    const t=1/(1+p*x);
    const y=1-(((((a5*t+a4)*t)+a3)*t+a2)*t+a1)*t*Math.exp(-x*x);
    return sign*y;
  }

  function normalPDF(x, mu, sigma) {
    return (1/(sigma*Math.sqrt(2*Math.PI)))*Math.exp(-0.5*((x-mu)/sigma)**2);
  }

  function normalCDF(x, mu, sigma) {
    return 0.5*(1+erf((x-mu)/(sigma*Math.sqrt(2))));
  }

  function normalProbBetween(a, b, mu, sigma) {
    return normalCDF(b,mu,sigma)-normalCDF(a,mu,sigma);
  }

  // ─── Uniform ───
  function uniformPDF(x, a, b) {
    if(x<a||x>b) return 0;
    return 1/(b-a);
  }

  function uniformProb(a, b, lo, hi) {
    const L=Math.max(a,lo), H=Math.min(b,hi);
    if(L>=H) return 0;
    return (H-L)/(b-a);
  }

  // ─── Triangular ───
  function triangularPDF(x, a, b, c) {
    if(x<a||x>b) return 0;
    if(x<=c) return 2*(x-a)/((b-a)*(c-a));
    return 2*(b-x)/((b-a)*(b-c));
  }

  function triangularCDF(x, a, b, c) {
    if(x<=a) return 0;
    if(x>=b) return 1;
    if(x<=c) return (x-a)**2/((b-a)*(c-a));
    return 1-(b-x)**2/((b-a)*(b-c));
  }

  function triangularProbBetween(lo, hi, a, b, c) {
    const L=Math.max(a,lo), H=Math.min(b,hi);
    if(L>=H) return 0;
    return triangularCDF(H,a,b,c)-triangularCDF(L,a,b,c);
  }

  // ─── Linear (increasing f(x)=2(x-a)/(b-a)^2, or decreasing) ───
  function linearPDF(x, a, b, increasing) {
    if(x<a||x>b) return 0;
    if(increasing) return 2*(x-a)/(b-a)**2;
    return 2*(b-x)/(b-a)**2;
  }

  function linearCDF(x, a, b, increasing) {
    if(x<=a) return 0;
    if(x>=b) return 1;
    if(increasing) return (x-a)**2/(b-a)**2;
    return 1-(b-x)**2/(b-a)**2;
  }

  function linearProbBetween(lo, hi, a, b, increasing) {
    const L=Math.max(a,lo), H=Math.min(b,hi);
    if(L>=H) return 0;
    return linearCDF(H,a,b,increasing)-linearCDF(L,a,b,increasing);
  }

  // ─── Piecewise ───
  function piecewisePDF(x, pieces) {
    for(const p of pieces) {
      if(x>=p.a && x<=p.b) {
        // Evaluate formula: support c (constant), linear with slope
        return evalFormula(p.formula, x, p.a, p.b);
      }
    }
    return 0;
  }

  function evalFormula(formula, x, a, b) {
    try {
      const scope = {x, a, b};
      // Simple safe eval
      const fn = new Function('x','a','b', `"use strict"; return (${formula});`);
      const val = fn(x, a, b);
      return isFinite(val) && val>=0 ? val : 0;
    } catch(e) { return 0; }
  }

  function piecewiseCDF(x, pieces) {
    // Numerical integration
    let total = 0;
    const sorted = [...pieces].sort((p,q)=>p.a-q.a);
    for(const p of sorted) {
      const lo = p.a, hi = Math.min(p.b, x);
      if(hi<=lo) continue;
      total += numericalIntegral(t=>piecewisePDF(t,pieces), lo, hi, 200);
      if(x<=p.b) break;
    }
    return Math.min(1, Math.max(0, total));
  }

  function piecewiseProbBetween(lo, hi, pieces) {
    return numericalIntegral(x=>piecewisePDF(x,pieces), lo, hi, 400);
  }

  // ─── Numerical Integration (Simpson's rule) ───
  function numericalIntegral(f, a, b, n=500) {
    if(a>=b) return 0;
    if(n%2!==0) n++;
    const h=(b-a)/n;
    let s=f(a)+f(b);
    for(let i=1;i<n;i++) {
      s += (i%2===0?2:4)*f(a+i*h);
    }
    return s*h/3;
  }

  // ─── Statistics helpers ───
  function mean(data) { return data.reduce((a,b)=>a+b,0)/data.length; }
  function variance(data) {
    const m=mean(data);
    return data.reduce((a,b)=>a+(b-m)**2,0)/data.length;
  }
  function std(data) { return Math.sqrt(variance(data)); }
  function min(data) { return Math.min(...data); }
  function max(data) { return Math.max(...data); }

  // ─── Parameter estimation ───
  function fitUniform(data) {
    return { a: min(data), b: max(data) };
  }

  function fitNormal(data) {
    return { mu: mean(data), sigma: std(data) };
  }

  function fitTriangular(data) {
    const a=min(data), b=max(data);
    const m=mean(data);
    // Method of moments: E[X]=(a+b+c)/3 => c=3m-a-b
    let c=3*m-a-b;
    c=Math.max(a, Math.min(b, c));
    return { a, b, c };
  }

  function fitLinear(data) {
    const a=min(data), b=max(data);
    const m=mean(data);
    const increasing = m > (a+b)/2;
    return { a, b, increasing };
  }

  function fitPiecewiseUniform(data, numBins=4) {
    const a=min(data), b=max(data);
    const w=(b-a)/numBins;
    const pieces=[];
    for(let i=0;i<numBins;i++){
      const lo=a+i*w, hi=a+(i+1)*w;
      const count=data.filter(x=>x>=lo&&x<(i===numBins-1?hi+1e-9:hi)).length;
      const density=count/(data.length*w);
      pieces.push({a:lo, b:hi, formula:`${density.toFixed(6)}`});
    }
    return pieces;
  }

  // ─── Histogram ───
  function buildHistogram(data, numBins=20) {
    const mn=min(data), mx=max(data);
    const w=(mx-mn)/numBins;
    const bins=[];
    for(let i=0;i<numBins;i++){
      const lo=mn+i*w, hi=mn+(i+1)*w;
      const count=data.filter(x=>x>=lo&&x<(i===numBins-1?hi+1e-9:hi)).length;
      bins.push({lo,hi,mid:(lo+hi)/2,density:count/(data.length*w),count});
    }
    return {bins, min:mn, max:mx, binWidth:w};
  }

  return {
    erf,
    normalPDF, normalCDF, normalProbBetween,
    uniformPDF, uniformProb,
    triangularPDF, triangularCDF, triangularProbBetween,
    linearPDF, linearCDF, linearProbBetween,
    piecewisePDF, piecewiseCDF, piecewiseProbBetween,
    evalFormula,
    numericalIntegral,
    mean, variance, std, min, max,
    fitUniform, fitNormal, fitTriangular, fitLinear, fitPiecewiseUniform,
    buildHistogram
  };
})();
