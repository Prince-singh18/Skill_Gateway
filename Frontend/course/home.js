
// ==========================================
// WATCH THIS BUTTON - SMOOTH SCROLL
// ==========================================

const watchThisButton = document.querySelector(".btn-signing-main");
const videoSection = document.getElementById("video-link-section");

if (watchThisButton && videoSection) {
  watchThisButton.addEventListener("click", function (event) {
    event.preventDefault();

    videoSection.scrollIntoView({
      behavior: "smooth",
    });
  });
}


// ==========================================
// CHECK COURSES BUTTON - SMOOTH SCROLL
// ==========================================

const checkCoursesButton = document.querySelector(".btn-get-started");
const coursesSection = document.getElementById("courses-section-link");

if (checkCoursesButton && coursesSection) {
  checkCoursesButton.addEventListener("click", function (event) {
    event.preventDefault();

    coursesSection.scrollIntoView({
      behavior: "smooth",
    });
  });
}


// ==========================================
// NAVBAR USER AVATAR + USERNAME
// ==========================================

const avatarImg = document.getElementById("profile-icon");
const nameSpan = document.getElementById("nav-user-name");
const emailSpan = document.getElementById("nav-user-email");

try {
  const name = localStorage.getItem("skill_user_name") || "User";
  const email = localStorage.getItem("skill_user_email");

  // Get avatar belonging to the current logged-in account
  const avatar = email
    ? localStorage.getItem(`skill_user_avatar_${email}`)
    : localStorage.getItem("skill_user_avatar");

  // Show username only
  if (nameSpan) {
    nameSpan.textContent = name;
  }

  // Hide email from navbar
  if (emailSpan) {
    emailSpan.textContent = "";
    emailSpan.style.display = "none";
  }

  // Default avatar based on username
  const defaultAvatar =
    `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=111827&color=fff`;

  if (avatarImg) {
    if (avatar) {
      avatarImg.src = avatar;
    } else {
      avatarImg.src = defaultAvatar;
    }

    avatarImg.onerror = function () {
      this.onerror = null;
      this.src = defaultAvatar;
    };
  }

} catch (error) {
  console.warn("Navbar profile loading error:", error);
}
