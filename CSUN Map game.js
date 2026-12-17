const LOCATIONS = [
  {
    name: "The Soraya",
    grid: "E1",
    bounds: { north: 34.23644, south: 34.23554, east: -118.528125, west: -118.529025 }
  },
  {
    name: "Campus Store",
    grid: "E2",
    bounds: { north: 34.237828, south: 34.236928, east: -118.5277211, west: -118.5286211 }
  },
  {
    name: "Bayramian Hall",
    grid: "C4",
    bounds: { north: 34.24076, south: 34.23986, east: -118.53035, west: -118.53125 }
  },
  {
    name: "Chaparral Hall",
    grid: "F3",
    bounds: { north: 34.23869, south: 34.23779, east: -118.52652, west: -118.52742 }
  },
  {
    name: "Matador Soccer Field",
    bounds: { north: 34.24388, south: 34.2428, east: -118.52472, west: -118.5258 }
  }
];

const CSUN_CENTER = { lat: 34.239665, lng: -118.52803 };
const TOTAL_LOCATIONS = LOCATIONS.length;
const HIGH_SCORE_KEY = "csunLocationGameHighScore";
let map;
let gameOrder = [];
let roundIndex = 0;
let score = 0;
let highScore = 0;
let answered = false;
const targetRectangles = [];
const answerLabels = [];
let latestTargetRectangle = null;
let gameStartedAt = 0;
let timerInterval = null;
let pulseInterval = null;

// Google Maps calls this function through the callback in CSUN Map game.html.
function initMap() {
  map = new google.maps.Map(document.getElementById("map"), {
    center: CSUN_CENTER,
    zoom: window.innerWidth <= 700 ? 15.5 : 16.5,
    isFractionalZoomEnabled: true,
    mapTypeId: "roadmap",
    renderingType: "RASTER",
    styles: [
      {
        featureType: "all",
        elementType: "labels",
        stylers: [{ visibility: "off" }]
      }
    ],
    disableDefaultUI: true,
    gestureHandling: "none",
    draggable: false,
    scrollwheel: false,
    keyboardShortcuts: false,
    disableDoubleClickZoom: true,
    clickableIcons: false,
    draggableCursor: "crosshair"
  });

  document.getElementById("next-button").addEventListener("click", handleNextButton);
  startGame();
  map.addListener("dblclick", handleGuess);
}

function startGame() {
  gameOrder = shuffleLocations();
  roundIndex = 0;
  score = 0;
  answered = false;
  clearTargetRectangles();
  stopTimer();
  highScore = readHighScore();
  document.getElementById("score").textContent = `Score: 0 / ${TOTAL_LOCATIONS}`;
  updateHighScoreDisplay();
  document.getElementById("next-button").hidden = true;
  showCurrentLocation();
  startTimer();
}

function shuffleLocations() {
  const shuffled = LOCATIONS.slice();
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function showCurrentLocation() {
  const location = gameOrder[roundIndex];
  answered = false;
  document.getElementById("status").textContent = `Find: ${location.name}. Double-click your guess on the map.`;
  document.getElementById("progress").textContent = `Location ${roundIndex + 1} of ${TOTAL_LOCATIONS}`;
  document.getElementById("next-button").hidden = true;
}

function handleGuess(event) {
  if (answered || !event.latLng) return;
  answered = true;

  const location = gameOrder[roundIndex];
  const correct = isInsideLocation(event.latLng, location.bounds);
  if (correct) score += 1;

  showTargetArea(location.bounds, correct, location.name);
  if (correct) pulseTargetArea();

  document.getElementById("score").textContent = `Score: ${score} / ${TOTAL_LOCATIONS}`;
  const status = document.getElementById("status");
  status.textContent = correct
    ? `Correct! You found ${location.name}.`
    : `Wrong. ${location.name} is shown in red.`;

  const nextButton = document.getElementById("next-button");
  if (roundIndex === TOTAL_LOCATIONS - 1) {
    finishGame();
    nextButton.textContent = "Play again";
  } else {
    nextButton.textContent = "Next location";
  }
  nextButton.hidden = false;
}

function isInsideLocation(point, bounds) {
  const latitude = point.lat();
  const longitude = point.lng();

  return latitude <= bounds.north &&
    latitude >= bounds.south &&
    longitude <= bounds.east &&
    longitude >= bounds.west;
}

function showTargetArea(bounds, correct, locationName) {
  stopTargetPulse();
  latestTargetRectangle = new google.maps.Rectangle({
    map,
    bounds,
    strokeColor: correct ? "#188038" : "#d93025",
    strokeOpacity: 0.95,
    strokeWeight: 3,
    fillColor: correct ? "#34a853" : "#ea4335",
    fillOpacity: 0.4,
    clickable: false
  });
  targetRectangles.push(latestTargetRectangle);
  addAnswerLabel(locationName, bounds, correct);
}

function addAnswerLabel(locationName, bounds, correct) {
  const position = new google.maps.LatLng(
    (bounds.north + bounds.south) / 2,
    (bounds.east + bounds.west) / 2
  );
  const label = new google.maps.OverlayView();

  label.onAdd = function () {
    const element = document.createElement("div");
    element.className = `map-answer-label ${correct ? "is-correct" : "is-wrong"}`;
    element.textContent = locationName;
    element.setAttribute("aria-label", locationName);
    this.element = element;
    this.getPanes().floatPane.appendChild(element);
  };

  label.draw = function () {
    if (!this.element) return;
    const point = this.getProjection().fromLatLngToDivPixel(position);
    if (!point) return;
    this.element.style.left = `${point.x}px`;
    this.element.style.top = `${point.y}px`;
  };

  label.onRemove = function () {
    if (this.element) {
      this.element.remove();
      this.element = null;
    }
  };

  label.setMap(map);
  answerLabels.push(label);
}

function pulseTargetArea() {
  if (!latestTargetRectangle) return;
  stopTargetPulse();
  const rectangle = latestTargetRectangle;
  const opacitySteps = [0.18, 0.65, 0.2, 0.65, 0.4];
  let step = 0;

  pulseInterval = window.setInterval(() => {
    if (step >= opacitySteps.length) {
      stopTargetPulse();
      return;
    }

    rectangle.setOptions({ fillOpacity: opacitySteps[step] });
    step += 1;

    if (step >= opacitySteps.length) {
      stopTargetPulse();
    }
  }, 250);
}

function stopTargetPulse() {
  if (pulseInterval) {
    window.clearInterval(pulseInterval);
    pulseInterval = null;
  }
  if (latestTargetRectangle) {
    latestTargetRectangle.setOptions({ fillOpacity: 0.4 });
  }
}

function clearTargetRectangles() {
  stopTargetPulse();
  targetRectangles.forEach((rectangle) => rectangle.setMap(null));
  targetRectangles.length = 0;
  answerLabels.forEach((label) => label.setMap(null));
  answerLabels.length = 0;
  latestTargetRectangle = null;
}

function startTimer() {
  gameStartedAt = Date.now();
  updateTimerDisplay();
  timerInterval = window.setInterval(updateTimerDisplay, 1000);
}

function stopTimer() {
  if (timerInterval) {
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
  return Math.floor((Date.now() - gameStartedAt) / 1000);
}

function updateTimerDisplay() {
  const seconds = Math.floor((Date.now() - gameStartedAt) / 1000);
  document.getElementById("timer").textContent = `Time: ${formatTime(seconds)}`;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function finishGame() {
  const elapsedSeconds = stopTimer();
  const newRecord = score > highScore;
  if (newRecord) {
    highScore = score;
    saveHighScore(highScore);
  }
  updateHighScoreDisplay();

  document.getElementById("progress").textContent = `Game complete: ${TOTAL_LOCATIONS} locations`;
  const status = document.getElementById("status");
  status.textContent += ` Final score: ${score} out of ${TOTAL_LOCATIONS} in ${formatTime(elapsedSeconds)}.`;
  if (newRecord) status.textContent += " New high score!";
}

function readHighScore() {
  try {
    const savedScore = Number(localStorage.getItem(HIGH_SCORE_KEY));
    if (Number.isInteger(savedScore) && savedScore >= 0) {
      return Math.min(savedScore, TOTAL_LOCATIONS);
    }
  } catch (error) {
    // The game can still run if browser storage is unavailable.
  }
  return 0;
}

function saveHighScore(value) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(value));
  } catch (error) {
    // The high score remains visible for this game if browser storage is unavailable.
  }
}

function updateHighScoreDisplay() {
  document.getElementById("high-score").textContent = `High score: ${highScore} / ${TOTAL_LOCATIONS}`;
}

function handleNextButton() {
  if (roundIndex === TOTAL_LOCATIONS - 1 && answered) {
    startGame();
    return;
  }

  if (!answered) return;
  roundIndex += 1;
  showCurrentLocation();
}

// Make the callback available to the Google Maps script in the HTML file.
window.initMap = initMap;
