// src/App.jsx
import React, { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import CoursePlayer from "./CoursePlayer";

const API_BASE = "";

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: {
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
  },
  validateStatus: () => true,
});

const getArray = (data, keys = []) => {
  if (Array.isArray(data)) return data;

  if (data && typeof data === "object") {
    for (const key of keys) {
      if (Array.isArray(data[key])) return data[key];
    }
  }

  console.warn("Expected array, received:", data);
  return [];
};

function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Light / Dark Mode Theme (persisted & synced with <html>)
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("skill_gateway_theme");
      if (saved === "dark" || saved === "light") return saved;
      return window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem("skill_gateway_theme", theme);
    } catch (err) {
      console.warn("Theme preference could not be saved:", err);
    }
  }, [theme]);

  const toggleTheme = () =>
    setTheme((current) => (current === "dark" ? "light" : "dark"));

  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [activity, setActivity] = useState([]);
  const [supportMessage, setSupportMessage] = useState("");
  const [supportList, setSupportList] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Active course player
  const [activeCourseId, setActiveCourseId] = useState(null);

  // Avatar popup
  const [showAvatarPopup, setShowAvatarPopup] = useState(false);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [avatarError, setAvatarError] = useState("");

  // Notifications
  const [notifications, setNotifications] = useState([]);
  const [showNotif, setShowNotif] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const notifRef = useRef(null);
  const avatarRef = useRef(null);

  // Close popovers & mobile drawer on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotif(false);
      }
      if (avatarRef.current && !avatarRef.current.contains(e.target)) {
        setShowAvatarPopup(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowNotif(false);
        setShowAvatarPopup(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const handleSelectTab = (tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  // ================== INVOICE DOWNLOAD ==================
  const downloadInvoice = (paymentId) => {
    if (!paymentId) {
      alert("Invoice not available for this course yet.");
      return;
    }
    window.open(`/api/invoice/${paymentId}`, "_blank");
  };

  // ---------- helper: format activity ----------
  const formatActivity = (rows) => {
    return getArray(rows, ["activities", "activity", "data", "rows"]).map(
      (a, index) => ({
        id: a.id || index + 1,
        text: a.text || a.description || "",
        time: a.time || a.created_at || "",
      })
    );
  };

  // ---------- helper: unread notifications count ----------
  const getUnreadCount = (list = []) =>
    list.filter((n) => {
      const v = n.is_read;
      return (
        v === 0 ||
        v === false ||
        v === "0" ||
        v === null ||
        typeof v === "undefined"
      );
    }).length;

  // ---------- helper: reload ONLY activity ----------
  const reloadActivity = async () => {
    try {
      const res = await api.get(`/api/dashboard/activity?_t=${Date.now()}`);
      if (res.status >= 200 && res.status < 300) {
        setActivity(formatActivity(res.data));
      }
    } catch (err) {
      console.error("Activity reload error:", err);
    }
  };

  // ---------- helper: reload notifications ----------
  const reloadNotifications = async () => {
    try {
      const res = await api.get(
        `/api/dashboard/notifications?_t=${Date.now()}`
      );
      if (res.status >= 200 && res.status < 300) {
        const list = getArray(res.data, ["notifications", "data", "rows"]);
        setNotifications(list);
        setUnreadCount(getUnreadCount(list));
      }
    } catch (err) {
      console.error("Notifications fetch error:", err);
    }
  };

  // ---------- helper: reload overview + courses ----------
  const reloadCoursesAndStats = async () => {
    try {
      const ts = Date.now();
      const [overviewRes, coursesRes] = await Promise.all([
        api.get(`/api/dashboard/overview?_t=${ts}`),
        api.get(`/api/dashboard/courses?_t=${ts}`),
      ]);

      const overviewData =
        overviewRes.status >= 200 && overviewRes.status < 300
          ? overviewRes.data
          : { total_courses: 0, hours_learned: 0, certificates: 0 };

      setStats([
        {
          id: 1,
          label: "Total Courses",
          value: overviewData.total_courses || 0,
          tag: "",
        },
        {
          id: 2,
          label: "Hours Learned",
          value: overviewData.hours_learned || 0,
          tag: "Consistency 🔥",
        },
        {
          id: 3,
          label: "Certificates",
          value: overviewData.certificates || 0,
          tag: "More coming soon",
        },
      ]);

      const coursesData =
        coursesRes.status >= 200 && coursesRes.status < 300
          ? getArray(coursesRes.data, ["courses", "data", "rows"])
          : [];

      const formattedCourses = coursesData.map((c) => ({
        id: c.course_id,
        title: c.title,
        level: c.level || "Beginner",
        progress: c.progress || 0,
        lastLesson: c.last_lesson || "Start now",
        paymentId: c.payment_id,
      }));

      setCourses(formattedCourses);

      if (formattedCourses.length) {
        const stillExists = formattedCourses.find(
          (c) => c.id === selectedCourse?.id
        );
        setSelectedCourse(stillExists || formattedCourses[0]);
      } else {
        setSelectedCourse(null);
      }
    } catch (err) {
      console.error("reloadCoursesAndStats error:", err);
    }
  };

  // CoursePlayer progress update
  const handleProgressUpdate = async () => {
    await reloadCoursesAndStats();
    await reloadActivity();
    await reloadNotifications();
  };

  // ------------------- MAIN DASHBOARD LOAD -------------------
  const fetchAll = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      setErrorMsg("");

      const ts = Date.now();
      const [
        profileRes,
        overviewRes,
        coursesRes,
        activityRes,
        ticketsRes,
        notifRes,
      ] = await Promise.all([
        api.get(`/api/dashboard/profile?_t=${ts}`),
        api.get(`/api/dashboard/overview?_t=${ts}`),
        api.get(`/api/dashboard/courses?_t=${ts}`),
        api.get(`/api/dashboard/activity?_t=${ts}`),
        api.get(`/api/dashboard/support-tickets?_t=${ts}`),
        api.get(`/api/dashboard/notifications?_t=${ts}`),
      ]);

      if (profileRes.status === 401) {
        try {
          localStorage.removeItem("skill_user_name");
          localStorage.removeItem("skill_user_email");
          localStorage.removeItem("skill_user_avatar");
        } catch {}
        setUser(null);
        setErrorMsg("Not logged in (401). Please open /login.html and login.");
        setLoading(false);
        return;
      }

      if (
        !profileRes ||
        profileRes.status < 200 ||
        profileRes.status >= 300
      ) {
        throw new Error("Profile fetch failed");
      }

      const profileData = profileRes.data;
      const username = profileData.username || "Learner";
      const email = profileData.email || "";
      const backendAvatar = profileData.avatar_url || profileData.avatar;
      const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
        username
      )}&background=4f46e5&color=fff`;

      let avatarUrl;
      try {
        const emailKey = email ? `skill_user_avatar_${email}` : null;
        const storedAvatar = emailKey && localStorage.getItem(emailKey);
        avatarUrl = backendAvatar || storedAvatar || defaultAvatar;
      } catch {
        avatarUrl = backendAvatar || defaultAvatar;
      }

      const userObj = { name: username, email, avatar: avatarUrl };
      setUser(userObj);

      try {
        if (email) {
          localStorage.setItem(`skill_user_avatar_${email}`, avatarUrl);
          localStorage.setItem("skill_user_email", email);
        }
        localStorage.setItem("skill_user_avatar", avatarUrl);
        localStorage.setItem("skill_user_name", username);
      } catch (e) {
        console.warn("LocalStorage error:", e);
      }

      const overviewData =
        overviewRes.status >= 200 && overviewRes.status < 300
          ? overviewRes.data
          : { total_courses: 0, hours_learned: 0, certificates: 0 };

      setStats([
        {
          id: 1,
          label: "Total Courses",
          value: overviewData.total_courses || 0,
          tag: "",
        },
        {
          id: 2,
          label: "Hours Learned",
          value: overviewData.hours_learned || 0,
          tag: "Consistency 🔥",
        },
        {
          id: 3,
          label: "Certificates",
          value: overviewData.certificates || 0,
          tag: "More coming soon",
        },
      ]);

      const coursesData =
        coursesRes.status >= 200 && coursesRes.status < 300
          ? getArray(coursesRes.data, ["courses", "data", "rows"])
          : [];

      const formattedCourses = (coursesData || []).map((c) => ({
        id: c.course_id,
        title: c.title,
        level: c.level || "Beginner",
        progress: c.progress || 0,
        lastLesson: c.last_lesson || "Start now",
        paymentId: c.payment_id,
      }));

      setCourses(formattedCourses);
      setSelectedCourse((prev) => {
        if (!formattedCourses.length) return null;
        const found = formattedCourses.find((c) => c.id === prev?.id);
        return found || formattedCourses[0];
      });

      const activityData =
        activityRes.status >= 200 && activityRes.status < 300
          ? getArray(activityRes.data, ["activities", "activity", "data", "rows"])
          : [];
      setActivity(formatActivity(activityData));

      const ticketsData =
        ticketsRes.status >= 200 && ticketsRes.status < 300
          ? getArray(ticketsRes.data, ["tickets", "data", "rows"])
          : [];
      const formattedTickets = (ticketsData || []).map((t) => ({
        id: t.id,
        text: t.message || t.text || t.body || t.content || "",
        status: t.status || "open",
        created_at: t.created_at || t.createdAt || null,
      }));
      setSupportList(formattedTickets);

      if (notifRes.status >= 200 && notifRes.status < 300) {
        const list = getArray(notifRes.data, ["notifications", "data", "rows"]);
        setNotifications(list);
        setUnreadCount(getUnreadCount(list));
      }
    } catch (err) {
      console.error("Dashboard load error:", err);
      setErrorMsg("Failed to load dashboard. Please refresh or try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll(true);

    const handlePageShow = (event) => {
      if (event.persisted) {
        setUser(null);
        fetchAll(true);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchAll(false);
      }
    };

    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchAll]);

  useEffect(() => {
    if (activeTab === "overview" || activeTab === "activity") {
      reloadActivity();
    }
  }, [activeTab]);

  const filteredCourses = courses.filter((c) =>
    c.title.toLowerCase().includes(search.toLowerCase())
  );

  // Support ticket + admin copy
  const handleSupportSubmit = async (e) => {
    e.preventDefault();
    if (!supportMessage.trim()) return;

    try {
      const ticketRes = await api.post("/api/dashboard/support-tickets", {
        subject: "Dashboard support",
        message: supportMessage.trim(),
      });

      if (ticketRes.status === 401) {
        window.location.href = "/login.html";
        return;
      }

      if (ticketRes.status < 200 || ticketRes.status >= 300) {
        throw new Error("Support ticket submit failed");
      }

      try {
        await api.post("/api/support", {
          name: user?.name || "Dashboard User",
          email: user?.email || "no-email@skill.com",
          message: supportMessage.trim(),
        });
      } catch (copyErr) {
        console.warn("Admin support copy failed (ignored):", copyErr);
      }

      const created = ticketRes.data?.ticket || ticketRes.data?.data;
      const newTicket = created
        ? {
            id: created.id,
            text: created.message || created.text || supportMessage.trim(),
            status: created.status || "open",
            created_at:
              created.created_at ||
              created.createdAt ||
              new Date().toISOString(),
          }
        : {
            id: Date.now(),
            text: supportMessage.trim(),
            status: "open",
            created_at: new Date().toISOString(),
          };

      setSupportList((prev) => [newTicket, ...prev]);
      setSupportMessage("");
    } catch (err) {
      console.error(err);
      alert("Failed to submit support ticket. Please try again.");
    }
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem("skill_user_name");
      localStorage.removeItem("skill_user_email");
      localStorage.removeItem("skill_user_avatar");
      setUser(null);

      const res = await api.get("/logout");

      if (res.status >= 200 && res.status < 400) {
        window.location.replace("/login.html");
      } else {
        alert("Logout failed. Please try again.");
      }
    } catch (error) {
      console.error("Logout error:", error);
      alert("Unable to logout. Please try again.");
    }
  };

  const handleLogoClick = () => {
    window.location.href = "/Frontend/course/home.html";
  };

  const firstName = user?.name?.split(" ")[0] || "Learner";

  // ------------------- AVATAR HANDLERS -------------------
  const handleAvatarClick = () => {
    setShowNotif(false);
    setAvatarError("");
    setAvatarFile(null);
    setAvatarPreview("");
    setShowAvatarPopup((v) => !v);
  };

  const handleAvatarFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarError("Please select an image file only.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("Max file size is 2 MB.");
      return;
    }

    setAvatarFile(file);
    setAvatarError("");

    const reader = new FileReader();
    reader.onload = () => setAvatarPreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleAvatarSave = async (e) => {
    e.preventDefault();
    if (!avatarFile) {
      setAvatarError("Please choose an image first.");
      return;
    }

    try {
      setAvatarError("");

      const formData = new FormData();
      formData.append("avatar", avatarFile);

      const res = await api.post("/api/dashboard/avatar", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.status === 401) {
        window.location.href = "/login.html";
        return;
      }

      if (res.status < 200 || res.status >= 300 || !res.data.success) {
        throw new Error("Avatar upload failed");
      }

      const rawPath = res.data.avatar_url;
      const newAvatarUrl = rawPath.startsWith("http")
        ? rawPath
        : `${API_BASE}${rawPath}`;

      setUser((prev) =>
        prev
          ? {
              ...prev,
              avatar: newAvatarUrl,
            }
          : prev
      );

      try {
        if (user?.email) {
          localStorage.setItem(`skill_user_avatar_${user.email}`, newAvatarUrl);
        }
        localStorage.setItem("skill_user_avatar", newAvatarUrl);
      } catch (err) {
        console.warn("LocalStorage avatar save error:", err);
      }

      setShowAvatarPopup(false);
      setAvatarFile(null);
      setAvatarPreview("");
    } catch (err) {
      console.error(err);
      setAvatarError("Failed to upload avatar. Please try again.");
    }
  };

  // ------------------- NOTIFICATION HANDLERS -------------------
  const handleNotifClick = async () => {
    setShowAvatarPopup(false);
    const next = !showNotif;
    setShowNotif(next);

    if (next) {
      await reloadNotifications();

      if (unreadCount > 0) {
        try {
          await api.post("/api/dashboard/notifications/read");
          setUnreadCount(0);
          setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
        } catch (err) {
          console.error("Notif read error:", err);
        }
      }
    }
  };

  // ------------------- RENDER -------------------
  return (
    <div className="dash-root" data-theme={theme}>
      {/* Mobile / Tablet Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="dash-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar (Fixed on Desktop, Slide-Out Drawer on Mobile/Tablet) */}
      <aside className={`dash-sidebar ${mobileMenuOpen ? "is-open" : ""}`}>
        <div className="dash-sidebar-header">
          <div
            className="dash-logo"
            onClick={handleLogoClick}
            style={{ cursor: "pointer" }}
          >
            <span className="logo-dot" />
            <span className="logo-text">Skill Gateway</span>
          </div>

          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            ✕
          </button>
        </div>

        <nav className="dash-nav" aria-label="Dashboard sections">
          <button
            className={
              "nav-item" + (activeTab === "overview" ? " nav-item-active" : "")
            }
            onClick={() => handleSelectTab("overview")}
          >
            <span className="nav-icon">🏠</span>
            <span className="nav-label">Overview</span>
          </button>
          <button
            className={
              "nav-item" + (activeTab === "courses" ? " nav-item-active" : "")
            }
            onClick={() => handleSelectTab("courses")}
          >
            <span className="nav-icon">📚</span>
            <span className="nav-label">My Courses</span>
          </button>
          <button
            className={
              "nav-item" + (activeTab === "activity" ? " nav-item-active" : "")
            }
            onClick={() => handleSelectTab("activity")}
          >
            <span className="nav-icon">⚡</span>
            <span className="nav-label">Activity</span>
          </button>
          <button
            className={
              "nav-item" + (activeTab === "support" ? " nav-item-active" : "")
            }
            onClick={() => handleSelectTab("support")}
          >
            <span className="nav-icon">💬</span>
            <span className="nav-label">Support</span>
          </button>
        </nav>

        <div className="dash-sidebar-footer">
          <div className="sidebar-tip-card">
            <p className="sidebar-tip-title">Today&apos;s tip</p>
            <p className="sidebar-tip-text">
              45–60 minutes of focused learning &amp; a short revision is better
              than 4 hours of scrolling. 🧠
            </p>
          </div>
          <button className="sidebar-logout" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="dash-main">
        {/* Topbar */}
        <header className="dash-topbar">
          <div className="dash-topbar-left">
            {/* Easy-Access Menu Button (Mobile & Tablet) */}
            <button
              type="button"
              className="menu-toggle-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open sections menu"
              aria-expanded={mobileMenuOpen}
            >
              <span className="menu-toggle-bars" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="menu-toggle-text">Menu</span>
            </button>

            <div className="dash-title-wrap">
              <h1 className="dash-title">Hi, {firstName} 👋</h1>
              <p className="dash-subtitle">Welcome back to your dashboard.</p>
            </div>
          </div>

          <div className="dash-topbar-right">
            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              <span className="theme-toggle-icon" aria-hidden="true">
                {theme === "dark" ? "☀️" : "🌙"}
              </span>
              <span className="theme-toggle-label">
                {theme === "dark" ? "Light" : "Dark"}
              </span>
            </button>

            {/* Search */}
            <div className="dash-search">
              <input
                type="text"
                placeholder="Search your courses..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* Notifications */}
            <div className="notif-wrapper" ref={notifRef}>
              <button
                type="button"
                className={`dash-icon-btn ${showNotif ? "is-active" : ""}`}
                title="Notifications"
                aria-label="Notifications"
                aria-expanded={showNotif}
                onClick={handleNotifClick}
              >
                <span className="bell-icon">🔔</span>
                {unreadCount > 0 && (
                  <span className="notif-dot">{unreadCount}</span>
                )}
              </button>

              {showNotif && (
                <div className="notif-popover" role="dialog" aria-label="Notifications">
                  <div className="notif-header">
                    <span>Notifications</span>
                    <button
                      type="button"
                      className="popover-close-btn"
                      onClick={() => setShowNotif(false)}
                      aria-label="Close notifications"
                    >
                      ×
                    </button>
                  </div>

                  {!notifications.length ? (
                    <div className="notif-empty-state">
                      <span className="notif-empty-icon">🔕</span>
                      <p>You&apos;re all caught up! No notifications yet.</p>
                    </div>
                  ) : (
                    <div className="notif-list">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={
                            "notif-item" + (n.is_read ? "" : " notif-item-unread")
                          }
                        >
                          <p className="notif-text">{n.message}</p>
                          <p className="notif-time">{n.time}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User / Avatar */}
            <div className="dash-user" ref={avatarRef}>
              <button
                type="button"
                className={`dash-user-trigger ${showAvatarPopup ? "is-active" : ""}`}
                onClick={handleAvatarClick}
                title="Profile & avatar settings"
                aria-expanded={showAvatarPopup}
              >
                <div className="dash-user-avatar-wrapper">
                  {user ? (
                    <img loading="lazy" decoding="async" src={user.avatar} alt={user.name || "avatar"} />
                  ) : (
                    <span className="avatar-fallback">👤</span>
                  )}
                </div>

                <div className="dash-user-meta">
                  <p className="dash-user-name">{user?.name || "Loading..."}</p>
                  <p className="dash-user-email">{user?.email || ""}</p>
                </div>
              </button>

              {/* Avatar & Profile Modal */}
              {showAvatarPopup && (
                <div className="avatar-modal" role="dialog" aria-label="Profile photo">
                  <div className="avatar-modal-header">
                    <span>Profile &amp; Photo</span>
                    <button
                      type="button"
                      className="avatar-modal-close"
                      onClick={() => setShowAvatarPopup(false)}
                      aria-label="Close profile popup"
                    >
                      ×
                    </button>
                  </div>

                  <div className="avatar-modal-body">
                    <div className="avatar-modal-preview">
                      <img loading="lazy" decoding="async"
                        src={avatarPreview || user?.avatar}
                        alt="Avatar preview"
                      />
                    </div>

                    <div className="avatar-modal-info">
                      <div className="avatar-modal-name">
                        {user?.name || "Your account"}
                      </div>
                      <div className="avatar-modal-email">
                        {user?.email || ""}
                      </div>
                    </div>

                    <div className="avatar-modal-file">
                      <label className="avatar-modal-choose-btn">
                        Choose image
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarFileChange}
                          style={{ display: "none" }}
                        />
                      </label>
                      <span className="avatar-modal-file-name">
                        {avatarFile?.name || "No file chosen"}
                      </span>
                    </div>

                    <p className="avatar-modal-hint">PNG or JPG, max 2 MB</p>

                    {avatarError && (
                      <p className="avatar-modal-error">{avatarError}</p>
                    )}
                  </div>

                  <div className="avatar-modal-footer">
                    <button
                      type="button"
                      className="secondary-btn small"
                      onClick={() => setShowAvatarPopup(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="primary-btn small"
                      onClick={handleAvatarSave}
                    >
                      Save Photo
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Quick Section Pill Bar for Mobile/Tablet Instant Jump */}
        <div className="mobile-quick-tabs" role="tablist" aria-label="Quick section switcher">
          {[
            { id: "overview", icon: "🏠", label: "Overview" },
            { id: "courses", icon: "📚", label: "My Courses" },
            { id: "activity", icon: "⚡", label: "Activity" },
            { id: "support", icon: "💬", label: "Support" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`quick-tab-pill ${activeTab === tab.id ? "is-active" : ""}`}
              onClick={() => handleSelectTab(tab.id)}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <section className="dash-content">
          {loading && (
            <p style={{ padding: "12px" }}>Loading your dashboard...</p>
          )}
          {errorMsg && !loading && (
            <p style={{ padding: "12px", color: "var(--dash-danger)" }}>
              {errorMsg}
            </p>
          )}

          {!loading && !errorMsg && (
            <>
              {activeTab === "overview" && (
                <Overview
                  stats={stats || []}
                  courses={filteredCourses}
                  selectedCourse={selectedCourse}
                  setSelectedCourse={setSelectedCourse}
                  activity={activity}
                  onOpenCourse={(id) => setActiveCourseId(id)}
                />
              )}

              {activeTab === "courses" && (
                <CoursesTab
                  courses={filteredCourses}
                  selectedCourse={selectedCourse}
                  setSelectedCourse={setSelectedCourse}
                  onOpenCourse={(id) => setActiveCourseId(id)}
                  downloadInvoice={downloadInvoice}
                />
              )}

              {activeTab === "activity" && <ActivityTab activity={activity} />}

              {activeTab === "support" && (
                <SupportTab
                  supportMessage={supportMessage}
                  setSupportMessage={setSupportMessage}
                  handleSupportSubmit={handleSupportSubmit}
                  supportList={supportList}
                />
              )}
            </>
          )}
        </section>

        {/* Course player overlay */}
        {activeCourseId && (
          <CoursePlayer
            courseId={activeCourseId}
            onClose={() => setActiveCourseId(null)}
            onProgressUpdate={handleProgressUpdate}
          />
        )}
      </main>
    </div>
  );
}

/* ---------------- Child sections ---------------- */

function Overview({
  stats,
  courses,
  selectedCourse,
  setSelectedCourse,
  activity,
  onOpenCourse,
}) {
  return (
    <div className="grid-2-1 gap-24 fade-in-up">
      {/* Left column */}
      <div className="flex-column gap-24">
        <div className="stats-row">
          {stats.map((item) => (
            <div key={item.id} className="stat-card float-card">
              <p className="stat-label">{item.label}</p>
              <p className="stat-value">{item.value}</p>
              <p className="stat-tag">{item.tag}</p>
            </div>
          ))}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>Continue learning</h2>
            <span className="panel-chip">{courses.length} active courses</span>
          </div>
          <div className="course-list">
            {courses.map((course) => (
              <button
                key={course.id}
                className={
                  "course-item" +
                  (selectedCourse?.id === course.id
                    ? " course-item-active"
                    : "")
                }
                onClick={() => setSelectedCourse(course)}
              >
                <div>
                  <p className="course-title">{course.title}</p>
                  <p className="course-meta">
                    {course.level} • Last: {course.lastLesson}
                  </p>
                  <div className="progress-bar">
                    <div
                      className="progress-fill"
                      style={{ width: `${course.progress}%` }}
                    />
                  </div>
                </div>
                <span className="course-progress">{course.progress}%</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right column */}
      <div className="flex-column gap-24">
        <div className="panel highlight-card">
          <h2>Focused session</h2>
          {selectedCourse ? (
            <>
              <p className="highlight-title">{selectedCourse.title}</p>
              <p className="highlight-sub">
                You&apos;re just{" "}
                <strong>{100 - (selectedCourse.progress || 0)}%</strong> away
                from completion. Let&apos;s finish it today! 🚀
              </p>
              <div className="highlight-progress">
                <div
                  className="highlight-progress-fill"
                  style={{ width: `${selectedCourse.progress || 0}%` }}
                />
              </div>
              <button
                className="primary-btn"
                style={{ marginTop: "14px" }}
                onClick={() => onOpenCourse(selectedCourse.id)}
              >
                Continue course
              </button>
            </>
          ) : (
            <p className="panel-text" style={{ marginTop: "10px" }}>
              No course selected yet.
            </p>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>Recent activity</h2>
          </div>
          <ul className="activity-list">
            {activity.map((item) => (
              <li key={item.id} className="activity-item">
                <div className="activity-dot" />
                <div>
                  <p className="activity-text">{item.text}</p>
                  <p className="activity-time">{item.time}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function CoursesTab({
  courses,
  selectedCourse,
  setSelectedCourse,
  onOpenCourse,
  downloadInvoice,
}) {
  return (
    <div className="grid-2-1 gap-24 fade-in-up">
      <div className="panel">
        <div className="panel-header">
          <h2>All your courses</h2>
        </div>
        <div className="course-grid">
          {courses.map((course) => (
            <div
              key={course.id}
              className={
                "course-card float-card" +
                (selectedCourse?.id === course.id ? " course-card-active" : "")
              }
              onClick={() => setSelectedCourse(course)}
            >
              <p className="course-title">{course.title}</p>
              <p className="course-meta">{course.level}</p>

              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${course.progress}%` }}
                />
              </div>

              <p className="course-meta" style={{ marginTop: "8px" }}>
                Progress: <strong>{course.progress}%</strong>
              </p>

              <div className="course-card-actions">
                <button
                  className="secondary-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCourse(course.id);
                  }}
                >
                  Open course
                </button>

                <button
                  className="secondary-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    downloadInvoice(course.paymentId);
                  }}
                >
                  Download Invoice
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <h2>Next steps</h2>
        {selectedCourse ? (
          <>
            <p className="highlight-title">{selectedCourse.title}</p>
            <ul className="bullet-list">
              <li>Complete the next 2 lessons.</li>
              <li>Take quick notes while watching the videos.</li>
              <li>Attempt the quiz to lock the concepts.</li>
            </ul>
          </>
        ) : (
          <p className="panel-text" style={{ marginTop: "10px" }}>
            Select a course to see your learning plan.
          </p>
        )}
      </div>
    </div>
  );
}

function ActivityTab({ activity }) {
  return (
    <div className="panel fade-in-up">
      <div className="panel-header">
        <h2>Timeline</h2>
      </div>
      <ul className="activity-list big">
        {activity.map((item) => (
          <li key={item.id} className="activity-item">
            <div className="activity-dot" />
            <div>
              <p className="activity-text">{item.text}</p>
              <p className="activity-time">{item.time}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SkillBotMessage({ text }) {
  const source = String(text || "").replace(/\r\n/g, "\n");
  const lines = source.split("\n");
  const blocks = [];
  let paragraph = [];
  let list = [];
  let listType = null;
  let code = [];
  let inCode = false;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "p", value: paragraph.join(" ") });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list.length) {
      blocks.push({ type: listType, items: list });
      list = [];
      listType = null;
    }
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (line.startsWith("```")) {
      flushParagraph();
      flushList();
      if (inCode) {
        blocks.push({ type: "code", value: code.join("\n") });
        code = [];
      }
      inCode = !inCode;
      return;
    }
    if (inCode) {
      code.push(rawLine);
      return;
    }
    if (!line) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: `h${heading[1].length}`, value: heading[2] });
      return;
    }

    const bullet = line.match(/^[-*•]\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph();
      const nextType = bullet ? "ul" : "ol";
      if (listType && listType !== nextType) flushList();
      listType = nextType;
      list.push((bullet || numbered)[1]);
      return;
    }

    flushList();
    paragraph.push(line);
  });

  if (inCode) blocks.push({ type: "code", value: code.join("\n") });
  flushParagraph();
  flushList();

  const renderInline = (value) => {
    return value.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : (
        part
      )
    );
  };

  return (
    <div className="skillbot-rich-text">
      {blocks.map((block, index) => {
        if (block.type === "ul" || block.type === "ol") {
          const ListTag = block.type;
          return (
            <ListTag key="{index}">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ListTag>
          );
        }
        if (block.type === "code") {
          return (
            <pre className="skillbot-code" key={index}>
              <code>{block.value}</code>
            </pre>
          );
        }
        if (block.type.startsWith("h")) {
          const HeadingTag = block.type;
          return (
            <HeadingTag key="{index}">{renderInline(block.value)}</HeadingTag>
          );
        }
        return <p key={index}>{renderInline(block.value)}</p>;
      })}
    </div>
  );
}

/* ------------- Chatbot panel (AI) ------------- */

function ChatbotPanel() {
  const MAX_MESSAGES = 10;
  const [chatMessages, setChatMessages] = useState([
    {
      id: 1,
      from: "bot",
      text: "Hi! I'm SkillBot 🤖. Aapka issue short me batao (payment, login, course, etc.)",
      time: "now",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [sentCount, setSentCount] = useState(0);
  const [isBotTyping, setIsBotTyping] = useState(false);
  const [conversationId, setConversationId] = useState(null);

  const remaining = MAX_MESSAGES - sentCount;
  const inputDisabled = remaining <= 0 || isBotTyping;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || inputDisabled) return;

    const userText = chatInput.trim();

    const userMsg = {
      id: Date.now(),
      from: "user",
      text: userText,
      time: "just now",
    };

    const newHistory = [...chatMessages, userMsg];
    setChatMessages(newHistory);
    setChatInput("");
    setSentCount((c) => c + 1);
    setIsBotTyping(true);

    try {
      const res = await api.post("/api/skillbot/chat", {
        message: userText,
        conversationId: conversationId,
      });

      if (res.status < 200 || res.status >= 300) {
        throw new Error(
          res.data?.error ||
            res.data?.message ||
            `SkillBot request failed (${res.status})`
        );
      }

      if (res.data?.conversationId) {
        setConversationId(res.data.conversationId);
      }

      const botText =
        res.data?.reply || "AI reply missing, please try again.";

      const botMsg = {
        id: Date.now() + 1,
        from: "bot",
        text: botText,
        time: "just now",
      };

      setChatMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      console.error("SkillBot error:", err);
      const errorMsg = {
        id: Date.now() + 2,
        from: "bot",
        text: "Abhi AI se connect karne me problem aa rahi hai 😅. Thodi der baad try karo ya right side ka support form use karo.",
        time: "now",
      };
      setChatMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsBotTyping(false);
    }
  };

  return (
    <div className="panel chat-panel">
      <div className="panel-header">
        <h2>SkillBot (AI)</h2>
        <span className="panel-chip">
          {remaining > 0
            ? `${remaining} message${remaining === 1 ? "" : "s"} left`
            : "Limit reached"}
        </span>
      </div>
      <p className="panel-text">
        Ye AI based helper hai. Kabhi-kabhi galat bhi ho sakta hai, isliye
        serious issues ke liye support form bhi bharo.
      </p>

      <div className="chat-window">
        {chatMessages.map((m) => (
          <div
            key={m.id}
            className={
              "chat-bubble " +
              (m.from === "user" ? "chat-bubble-user" : "chat-bubble-bot")
            }
          >
            <div className="chat-text">
              <SkillBotMessage text="{m.text}"/>
            </div>
            <span className="chat-time">{m.time}</span>
          </div>
        ))}

        {isBotTyping && (
          <div className="chat-bubble chat-bubble-bot">
            <p className="chat-text">
              SkillBot is thinking<span className="chat-ellipsis">...</span>
            </p>
          </div>
        )}
      </div>

      <form onSubmit={handleSend} className="chat-input-row">
        <input
          type="text"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder={
            inputDisabled
              ? "Message limit finished. Please use the support form."
              : "Type your question here..."
          }
          disabled={inputDisabled}
        />
        <button type="submit" disabled={inputDisabled || !chatInput.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}

/* ------------- Support tab ------------- */

function SupportTab({
  supportMessage,
  setSupportMessage,
  handleSupportSubmit,
  supportList,
}) {
  return (
    <div className="grid-2-1 gap-24 fade-in-up">
      <ChatbotPanel/>

      <div className="panel">
        <div className="panel-header">
          <h2>Contact support</h2>
          <span className="panel-chip">Support form</span>
        </div>
        <p className="panel-text">
          If the chatbot doesn&apos;t fix your problem, write your full issue
          here: course name, order ID, phone/email, and what exactly went wrong.
        </p>
        <form onSubmit={handleSupportSubmit} className="support-form">
          <textarea
            rows="5"
            placeholder="Write your message here..."
            value={supportMessage}
            onChange={(e) => setSupportMessage(e.target.value)}
          />
          <button type="submit" className="primary-btn">
            Submit ticket
          </button>
        </form>

        <h2 style={{ marginTop: "14px", fontSize: "15px" }}>Your tickets</h2>
        {supportList.length === 0 ? (
          <p className="panel-text">No support tickets yet.</p>
        ) : (
          <ul className="ticket-list">
            {supportList.map((t) => (
              <li key={t.id} className="ticket-item">
                <div>
                  <p className="ticket-text">{t.text}</p>
                  <p className="ticket-meta">
                    {t.created_at
                      ? new Date(t.created_at).toLocaleString()
                      : "Just now"}
                  </p>
                </div>
                <span className="ticket-status">{t.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default App;