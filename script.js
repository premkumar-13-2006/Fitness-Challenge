const header = document.querySelector("[data-header]");
const nav = document.querySelector("[data-nav]");
const navToggle = document.querySelector("[data-nav-toggle]");
const workoutForm = document.querySelector("[data-workout-form]");
const formStatus = document.querySelector("[data-form-status]");
const leaderboardEl = document.querySelector("[PO[-PKOIUTDRS21data-leaderboard]");
const feedEl = document.querySelector("[data-feed]");
const liveStatus = document.querySelector("[data-live-status]");

const updateHeader = () => {
  header.classList.toggle("scrolled", window.scrollY > 12);
};

navToggle.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", String(isOpen));
  navToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
});

nav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    nav.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.setAttribute("aria-label", "Open navigation");
  });
});

window.addEventListener("scroll", updateHeader, { passive: true });
updateHeader();

const cards = document.querySelectorAll(".feature-card, .tech-panel, .timeline article, .live-card");

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.18 }
);

cards.forEach((card) => observer.observe(card));

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[char];
  });

const renderLeaderboard = (members = []) => {
  leaderboardEl.innerHTML = members
    .map(
      (member, index) => `
        <li>
          <span class="rank">${index + 1}</span>
          <span>
            <span class="member-name">${escapeHtml(member.name)}</span>
            <span class="member-meta">${member.streak} day streak</span>
          </span>
          <span class="points">${member.points} pts</span>
        </li>
      `
    )
    .join("");
};

const renderFeed = (workouts = []) => {
  feedEl.innerHTML = workouts
    .map(
      (workout) => `
        <li>
          <span class="activity-title">${escapeHtml(workout.name)} completed ${escapeHtml(workout.workout)}</span>
          <span class="activity-meta">+${workout.points} points · ${new Date(workout.createdAt).toLocaleString()}</span>
        </li>
      `
    )
    .join("");
};

const renderState = (state) => {
  renderLeaderboard(state.members);
  renderFeed(state.workouts);
};

const loadInitialState = async () => {
  const response = await fetch("/api/state");
  if (!response.ok) {
    throw new Error("Could not load live database.");
  }
  renderState(await response.json());
};

const connectRealtime = () => {
  if (!window.EventSource) {
    liveStatus.textContent = "Refresh";
    return;
  }

  const events = new EventSource("/api/events");

  events.addEventListener("state", (event) => {
    liveStatus.textContent = "Live";
    renderState(JSON.parse(event.data));
  });

  events.addEventListener("error", () => {
    liveStatus.textContent = "Reconnecting";
  });
};

workoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(workoutForm);
  const payload = {
    name: formData.get("name"),
    workout: formData.get("workout"),
    points: Number(formData.get("points")),
    streak: Number(formData.get("streak")),
  };

  formStatus.textContent = "Saving workout...";

  try {
    const response = await fetch("/api/workouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error("Workout save failed.");
    }

    workoutForm.reset();
    workoutForm.elements.points.value = 50;
    workoutForm.elements.streak.value = 1;
    formStatus.textContent = "Workout saved. Leaderboard updated live.";
  } catch (error) {
    formStatus.textContent = "Backend not running. Start the server to use live database.";
  }
});

loadInitialState()
  .then(connectRealtime)
  .catch(() => {
    liveStatus.textContent = "Offline";
    formStatus.textContent = "Start the backend server to enable real-time database updates.";
    renderLeaderboard([
      { name: "Arya", points: 1240, streak: 21 },
      { name: "You", points: 1118, streak: 18 },
      { name: "Maya", points: 1060, streak: 16 },
    ]);
    renderFeed([
      {
        name: "Demo User",
        workout: "sample workout",
        points: 50,
        createdAt: new Date().toISOString(),
      },
    ]);
  });
