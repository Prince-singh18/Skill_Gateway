// Mobile/Tablet Menu Auto-Close on Link Click
const menuIcon = document.querySelector("#menu-icon");
const navbar = document.querySelector(".navbar");

if (navbar) {
  navbar.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (menuIcon) menuIcon.classList.remove("bx-x");
      navbar.classList.remove("active");
    });
  });
}

// Select the Skills section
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
    { threshold: 0.5 }
  );
  observer.observe(skillsSection);
}

document.querySelectorAll('a[href="#skill"]').forEach((link) => {
  link.addEventListener("click", () => {
    setTimeout(() => {
      animateSkills();
    }, 500);
  });
});

// =========================================================
// DESKTOP & LAPTOP ONLY (> 1024px / 13.2-inch+ Screens):
// EXACT ORIGINAL THREE.JS + GSAP FROM 0874a1e
// =========================================================
if (window.innerWidth > 1024) {
  const loadScript = (src) =>
    new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      document.body.appendChild(s);
    });

  Promise.all([
    loadScript("https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js"),
    loadScript("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/gsap.min.js"),
  ])
    .then(() => loadScript("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/ScrollTrigger.min.js"))
    .then(() => {
      // NETWORK PARTICLE CONNECTION - THREE.JS
      const netScene = new THREE.Scene();
      const netCamera = new THREE.PerspectiveCamera(
        75,
        window.innerWidth / window.innerHeight,
        0.1,
        100
      );
      netCamera.position.z = 20;

      const netRenderer = new THREE.WebGLRenderer({ alpha: true });
      netRenderer.setSize(window.innerWidth, window.innerHeight);
      const canvasContainer = document.getElementById("network-canvas");
      if (canvasContainer) {
        canvasContainer.appendChild(netRenderer.domElement);
      }

      const PARTICLE_COUNT = 100;
      const particles = [];
      const lines = [];

      const particleGeometry = new THREE.SphereGeometry(0.1, 16, 16);
      const particleMaterial = new THREE.MeshBasicMaterial({ color: 0x00fff7 });

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const particle = new THREE.Mesh(particleGeometry, particleMaterial.clone());
        particle.position.set(
          THREE.MathUtils.randFloatSpread(30),
          THREE.MathUtils.randFloatSpread(20),
          THREE.MathUtils.randFloatSpread(15)
        );
        netScene.add(particle);
        particles.push(particle);
      }

      const lineMaterial = new THREE.LineBasicMaterial({
        color: 0x00fff7,
        transparent: true,
        opacity: 0.3,
      });

      function connectParticles() {
        lines.forEach((line) => netScene.remove(line));
        lines.length = 0;

        for (let i = 0; i < PARTICLE_COUNT; i++) {
          for (let j = i + 1; j < PARTICLE_COUNT; j++) {
            const p1 = particles[i].position;
            const p2 = particles[j].position;
            const dist = p1.distanceTo(p2);
            if (dist < 5) {
              const geometry = new THREE.BufferGeometry().setFromPoints([p1, p2]);
              const line = new THREE.Line(geometry, lineMaterial);
              netScene.add(line);
              lines.push(line);
            }
          }
        }
      }

      function animateNetwork() {
        requestAnimationFrame(animateNetwork);

        particles.forEach((p) => {
          p.position.x += Math.sin(Date.now() * 0.0009 + p.position.y) * 0.009;
          p.position.y += Math.cos(Date.now() * 0.0009 + p.position.x) * 0.009;
        });

        connectParticles();
        netRenderer.render(netScene, netCamera);
      }
      animateNetwork();

      window.addEventListener("resize", () => {
        netCamera.aspect = window.innerWidth / window.innerHeight;
        netCamera.updateProjectionMatrix();
        netRenderer.setSize(window.innerWidth, window.innerHeight);
      });

      // GSAP Scroll Animation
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

      // Continuous upward floating animation for timeline dots
      gsap.utils.toArray(".timeline-dot").forEach((dot, index) => {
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
    });
}

// Contact Form Submission
// Contact Form Submission
const contactForm = document.getElementById("contactForm");
if (contactForm) {
  contactForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const submitBtn = contactForm.querySelector('input[type="submit"], button[type="submit"]');
    const originalBtnText = submitBtn ? submitBtn.value : "Send Message";

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const subject = document.getElementById("subject").value.trim();
    const message = document.getElementById("message").value.trim();

    if (!name || !email || !message) {
      alert("Please fill Name, Email, and Message.");
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.value = "Sending...";
    }

    try {
      const res = await fetch("/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, subject, message }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.message || "Failed to send message.");
      } else {
        alert(data.message || "✅ Message received!");
        contactForm.reset();
      }
    } catch (err) {
      console.error("Contact Error:", err);
      alert("Network error: Could not reach server.");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.value = originalBtnText;
      }
    }
  });
}