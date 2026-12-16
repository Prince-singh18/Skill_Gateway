// ==========================================
// 1. MOBILE & TABLET HAMBURGER MENU TOGGLE
// ==========================================
const menuIcon = document.querySelector("#menu-icon");
const navbar = document.querySelector(".navbar");

if (menuIcon && navbar) {
  menuIcon.addEventListener("click", () => {
    menuIcon.classList.toggle("bx-x");
    navbar.classList.toggle("active");
  });

  navbar.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menuIcon.classList.remove("bx-x");
      navbar.classList.remove("active");
    });
  });
}

// ==========================================
// 2. SKILLS SECTION SCROLL ANIMATION
// ==========================================
const skillsSection = document.querySelector("#skill");

function animateSkills() {
  if (!skillsSection) return;
  skillsSection.classList.remove("skills-animate");
  void skillsSection.offsetWidth;
  skillsSection.classList.add("skills-animate");
}

if (skillsSection) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateSkills();
        }
      });
    },
    { threshold: 0.35 }
  );
  observer.observe(skillsSection);
}

document.querySelectorAll('a[href="#skill"]').forEach((link) => {
  link.addEventListener("click", () => {
    setTimeout(animateSkills, 500);
  });
});

// ==========================================
// 3. ZERO-LEAK NETWORK PARTICLE GRAPH (THREE.JS)
// ==========================================
(() => {
  const container = document.getElementById("network-canvas");
  const networkSection = document.getElementById("network");
  if (!container || !networkSection || typeof THREE === "undefined") return;

  const isTouchMobile =
    window.matchMedia("(max-width: 1024px) and (pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 1 && window.screen.width <= 1024);

  const PARTICLE_COUNT = isTouchMobile ? 24 : 100;
  const FRAME_INTERVAL = isTouchMobile ? 1000 / 30 : 0;
  let lastFrameTime = 0;
  const MAX_DIST_SQ = 25; // 5 * 5 (avoids slow Math.sqrt inside loop)
  const MAX_LINES = PARTICLE_COUNT * PARTICLE_COUNT;

  const netScene = new THREE.Scene();
  const netCamera = new THREE.PerspectiveCamera(
    75,
    container.clientWidth / (container.clientHeight || window.innerHeight),
    0.1,
    100
  );
  netCamera.position.z = 20;

  const netRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: !isTouchMobile });
  netRenderer.setPixelRatio(isTouchMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  netRenderer.setSize(container.clientWidth, container.clientHeight || window.innerHeight);
  container.appendChild(netRenderer.domElement);

  const particles = [];
  const particleGeometry = new THREE.SphereGeometry(0.11, isTouchMobile ? 8 : 16, isTouchMobile ? 8 : 16);
  const particleMaterial = new THREE.MeshBasicMaterial({ color: 0x00fff7 });

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const particle = new THREE.Mesh(particleGeometry, particleMaterial);
    particle.position.set(
      THREE.MathUtils.randFloatSpread(30),
      THREE.MathUtils.randFloatSpread(20),
      THREE.MathUtils.randFloatSpread(15)
    );
    particle.userData = {
      ox: particle.position.x,
      oy: particle.position.y,
      phase: Math.random() * Math.PI * 2,
    };
    netScene.add(particle);
    particles.push(particle);
  }

  // Single pre-allocated LineSegments buffer -> ZERO GPU memory leak!
  const linePositions = new Float32Array(MAX_LINES * 6);
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
  lineGeometry.setDrawRange(0, 0);

  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0x00fff7,
    transparent: true,
    opacity: 0.3,
  });
  const lineSegments = new THREE.LineSegments(lineGeometry, lineMaterial);
  netScene.add(lineSegments);

  let isVisible = false;
  new IntersectionObserver(
    (entries) => {
      isVisible = entries[0].isIntersecting;
    },
    { threshold: 0.05 }
  ).observe(networkSection);

  function animateNetwork(now = 0) {
    requestAnimationFrame(animateNetwork);
    if (!isVisible || document.hidden) return;
    if (FRAME_INTERVAL && now - lastFrameTime < FRAME_INTERVAL) return;
    lastFrameTime = now;

    const t = Date.now() * 0.0009;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = particles[i];
      p.position.x += Math.sin(t + p.position.y) * 0.009;
      p.position.y += Math.cos(t + p.position.x) * 0.009;
    }

    let vertexIndex = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p1 = particles[i].position;
      for (let j = i + 1; j < PARTICLE_COUNT; j++) {
        const p2 = particles[j].position;
        const dx = p1.x - p2.x;
        const dy = p1.y - p2.y;
        const dz = p1.z - p2.z;
        if (dx * dx + dy * dy + dz * dz < MAX_DIST_SQ) {
          linePositions[vertexIndex++] = p1.x;
          linePositions[vertexIndex++] = p1.y;
          linePositions[vertexIndex++] = p1.z;
          linePositions[vertexIndex++] = p2.x;
          linePositions[vertexIndex++] = p2.y;
          linePositions[vertexIndex++] = p2.z;
        }
      }
    }

    lineGeometry.setDrawRange(0, vertexIndex / 3);
    lineGeometry.attributes.position.needsUpdate = true;
    netRenderer.render(netScene, netCamera);
  }
  animateNetwork();

  window.addEventListener(
    "resize",
    () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      netCamera.aspect = w / h;
      netCamera.updateProjectionMatrix();
      netRenderer.setSize(w, h);
    },
    { passive: true }
  );
})();

// ==========================================
// 4. GSAP ANIMATIONS
// ==========================================
if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
  gsap.from("#network-canvas", {
    scrollTrigger: {
      trigger: ".network-graph",
      start: "top center",
      end: "bottom center",
      scrub: 1,
    },
    opacity: 0,
    scale: 0.9,
    ease: "power2.out",
  });

  const isTouchDevice =
    window.matchMedia("(max-width: 1024px) and (pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 1 && window.screen.width <= 1024);

  if (!isTouchDevice) gsap.utils.toArray(".timeline-dot").forEach((dot, index) => {
    const timeline = gsap.timeline({ repeat: -1 });
    timeline
      .fromTo(
        dot,
        { y: 0, opacity: 1 },
        {
          y: -40,
          opacity: 0.3,
          duration: 3,
          ease: "power1.inOut",
          delay: index * 0.5,
        }
      )
      .set(dot, { y: 0, opacity: 1 });
  });
}

// ==========================================
// 5. CONTACT FORM SUBMISSION
// ==========================================
const contactForm = document.getElementById("contactForm");
if (contactForm) {
  contactForm.addEventListener("submit", function (e) {
    e.preventDefault();

    const name = document.getElementById("name").value;
    const email = document.getElementById("email").value;
    const phone = document.getElementById("phone").value;
    const subject = document.getElementById("subject").value;
    const message = document.getElementById("message").value;

    fetch("/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, phone, subject, message }),
    })
      .then((res) => res.text())
      .then((data) => {
        alert(data);
        contactForm.reset();
      })
      .catch((err) => console.error("Error:", err));
  });
}
