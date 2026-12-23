(function(){
  var root=document.getElementById("strip-styles");
  if(!root)return;
  var strip=document.getElementById("ss-strip");
  var faces=[].slice.call(root.querySelectorAll(".ss-face"));
  var pills=[].slice.call(root.querySelectorAll(".ss-pill"));
  var num=document.getElementById("ss-num");
  var live=document.getElementById("ss-live");
  var names=["Gender Reveal (couples)","Gender Reveal (family)","Wedding","Quincea\u00f1era","Birthday","Black & White Glam"];
  var cur=0,busy=false,timer=null;
  var reduce=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function warm(i){var f=faces[i];if(!f)return;[].forEach.call(f.querySelectorAll("img"),function(im){im.loading="eager";});}
  function show(n,announce){
    n=(n+faces.length)%faces.length;
    if(n===cur)return;
    var prev=faces[cur],next=faces[n];
    warm(n);warm((n+1)%faces.length);
    prev.classList.remove("is-active");prev.classList.add("is-leaving");prev.setAttribute("aria-hidden","true");
    next.classList.remove("is-leaving");next.classList.add("is-active");next.setAttribute("aria-hidden","false");
    clearTimeout(timer);
    timer=setTimeout(function(){prev.classList.remove("is-leaving");},reduce?300:600);
    cur=n;
    pills.forEach(function(p,i){p.setAttribute("aria-pressed",i===cur?"true":"false");});
    if(num)num.textContent=String(cur+1);
    strip.setAttribute("aria-label","Sample 2 by 6 photo strip showing the "+names[cur]+" design. Tap or press to see the next design.");
    if(live&&announce!==false)live.textContent=names[cur]+" strip design, "+(cur+1)+" of "+faces.length;
  }
  strip.addEventListener("click",function(){show(cur+1);});
  pills.forEach(function(p){p.addEventListener("click",function(){show(parseInt(p.getAttribute("data-i"),10));});});
  strip.addEventListener("keydown",function(e){
    if(e.key==="ArrowRight"||e.key==="ArrowDown"){e.preventDefault();show(cur+1);}
    else if(e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();show(cur-1);}
  });
  // Warm the next design once the section is near the viewport.
  if("IntersectionObserver" in window){
    var io=new IntersectionObserver(function(en){if(en[0].isIntersecting){warm(1);io.disconnect();}},{rootMargin:"400px"});
    io.observe(root);
  } else { warm(1); }
  root.setAttribute("data-strip-ready","1");
})();
