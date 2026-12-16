document.addEventListener("DOMContentLoaded", () => {
  // 1. Mobile & Tablet Hamburger Menu
  const menuBtn = document.getElementById("menu-icon");
  const navbar = document.getElementById("navbar");

  if (menuBtn && navbar) {
    const icon = menuBtn.querySelector("i");

    menuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = navbar.classList.toggle("active");
      menuBtn.setAttribute("aria-expanded", String(isOpen));
      if (icon) {
        icon.classList.toggle("bx-menu", !isOpen);
        icon.classList.toggle("bx-x", isOpen);
      }
    });

    navbar.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navbar.classList.remove("active");
        menuBtn.setAttribute("aria-expanded", "false");
        if (icon) {
          icon.classList.add("bx-menu");
          icon.classList.remove("bx-x");
        }
      });
    });

    document.addEventListener("click", (e) => {
      if (!navbar.contains(e.target) && !menuBtn.contains(e.target)) {
        navbar.classList.remove("active");
        menuBtn.setAttribute("aria-expanded", "false");
        if (icon) {
          icon.classList.add("bx-menu");
          icon.classList.remove("bx-x");
        }
      }
    });
  }

  // 2. Lightweight Active Nav Link on Scroll
  const sections = document.querySelectorAll("section[id]");
  const navLinks = document.querySelectorAll(".navbar a");
  let scrollTicking = false;

  window.addEventListener(
    "scroll",
    () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        const scrollY = window.scrollY + 140;
        sections.forEach((sec) => {
          const top = sec.offsetTop;
          const height = sec.offsetHeight;
          const id = sec.getAttribute("id");
          if (scrollY >= top && scrollY < top + height) {
            navLinks.forEach((a) => {
              a.classList.toggle("active", a.getAttribute("href") === `#${id}`);
            });
          }
        });
        scrollTicking = false;
      });
    },
    { passive: true }
  );

  // 3. Desktop-Only Three.js Network Graph (> 1024px)
  if (window.innerWidth > 1024) {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js";
    script.onload = () => {
      const container = document.getElementById("network-canvas");
      const networkSection = document.getElementById("network");
      if (!container || !networkSection || !window.THREE) return;

      const PARTICLE_COUNT = 80;
      const MAX_DIST_SQ = 25;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        75,
        container.clientWidth / (container.clientHeight || 400),
        0.1,
        100
      );
      camera.position.z = 20;

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(container.clientWidth, container.clientHeight || 400);
      container.appendChild(renderer.domElement);

      const particles = [];
      const geo = new THREE.SphereGeometry(0.11, 10, 10);
      const mat = new THREE.MeshBasicMaterial({ color: 0x00fff7 });

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = new THREE.Mesh(geo, mat);
        p.position.set(
          THREE.MathUtils.randFloatSpread(30),
          THREE.MathUtils.randFloatSpread(18),
          THREE.MathUtils.randFloatSpread(12)
        );
        scene.add(p);
        particles.push(p);
      }

      const linePositions = new Float32Array(PARTICLE_COUNT * PARTICLE_COUNT * 6);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
      const lines = new THREE.LineSegments(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0x00fff7, transparent: true, opacity: 0.28 })
      );
      scene.add(lines);

      let isVisible = false;
      new IntersectionObserver(
        (entries) => {
          isVisible = entries[0].isIntersecting;
        },
        { threshold: 0.05 }
      ).observe(networkSection);

      function animate() {
        requestAnimationFrame(animate);
        if (!isVisible || document.hidden) return;
        const t = Date.now() * 0.0008;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          particles[i].position.x += Math.sin(t + particles[i].position.y) * 0.008;
          particles[i].position.y += Math.cos(t + particles[i].position.x) * 0.008;
        }
        let idx = 0;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const p1 = particles[i].position;
          for (let j = i + 1; j < PARTICLE_COUNT; j++) {
            const p2 = particles[j].position;
            const dx = p1.x - p2.x;
            const dy = p1.y - p2.y;
            const dz = p1.z - p2.z;
            if (dx * dx + dy * dy + dz * dz < MAX_DIST_SQ) {
              linePositions[idx++] = p1.x;
              linePositions[idx++] = p1.y;
              linePositions[idx++] = p1.z;
              linePositions[idx++] = p2.x;
              linePositions[idx++] = p2.y;
              linePositions[idx++] = p2.z;
            }
          }
        }
        lineGeo.setDrawRange(0, idx / 3);
        lineGeo.attributes.position.needsUpdate = true;
        renderer.render(scene, camera);
      }
      animate();
    };
    document.body.appendChild(script);
  }

  // 4. Contact Form Submission
  const contactForm = document.getElementById("contactForm");
  if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        name: document.getElementById("name").value.trim(),
        email: document.getElementById("email").value.trim(),
        phone: document.getElementById("phone").value.trim(),
        subject: document.getElementById("subject").value.trim(),
        message: document.getElementById("message").value.trim(),
      };

      try {
        const res = await fetch("/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.text();
        alert(data);
        contactForm.reset();
      } catch (err) {
        console.error("Contact form error:", err);
        alert("Failed to send message. Please try again.");
      }
    });
  }
});