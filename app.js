const $ = id => document.getElementById(id);

let currentUser = null, latestResult = null;

/* API helper */
async function api(path, opts = {}) {
    opts.headers = opts.headers || {};
    if (opts.body && !(opts.body instanceof FormData)) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch('/api/' + path, opts);
    return res.json();
}

/* REGISTER */
$('btn-register').onclick = async () => {
    const username = $('username').value.trim();
    const password = $('password').value;
    if (!username || !password) { alert("Enter username & password"); return; }
    const r = await api('register', { method: 'POST', body: { username, password } });
    alert(r.ok ? "✅ Registered! Login." : r.error || "❌ Registration failed");
};

/* LOGIN */
$('btn-login').onclick = async () => {
    const username = $('username').value.trim();
    const password = $('password').value;
    if (!username || !password) { alert("Enter username & password"); return; }

    const r = await api('login', { method: 'POST', body: { username, password } });

    if (r.ok) {
        currentUser = r.username;

        // Smooth transition: hide login, show dashboard
        const loginSection = $('login-section');
        loginSection.style.transition = 'opacity 0.5s';
        loginSection.style.opacity = 0;
        setTimeout(() => { loginSection.style.display = 'none'; }, 500);

        const dashboard = $('dashboard');
        dashboard.classList.remove('hidden');
        dashboard.style.opacity = 0;
        setTimeout(() => { dashboard.style.transition = 'opacity 0.5s'; dashboard.style.opacity = 1; }, 10);

        $('user-box').textContent = "👤 Signed in as " + currentUser;
    } else alert(r.error || "❌ Login failed");
};

/* LOGOUT */
$('btn-logout').onclick = async () => {
    await api('logout', { method: 'POST' });
    location.reload();
};

/* UPLOAD */
$('btn-upload').onclick = async () => {
    const eye = $('eye').files[0], nail = $('nail').files[0];
    if (!eye && !nail) { alert("Upload at least one image"); return; }

    $('loader').classList.remove('hidden');

    const form = new FormData();
    if (eye) form.append('eye', eye);
    if (nail) form.append('nail', nail);

    const res = await fetch('/api/upload', { method: 'POST', body: form });
    const data = await res.json();
    $('loader').classList.add('hidden');

    if (!data.ok) { alert(data.error || "❌ Upload failed"); return; }

    latestResult = data;
    displayResult(data);
};

/* DISPLAY RESULT */
function displayResult(data) {
    $('result').classList.remove('hidden');
    const sev = data.severity || "Unknown";
    const avg = data.avg_hb ?? 0;
    $('summary').innerHTML = `<strong>Severity:</strong> ${sev}<br><strong>Average HB:</strong> ${avg} g/dL`;
    showThumbs();
    drawHBMeter(avg, sev);
    showSuggestions(avg, sev);
}

/* SHOW THUMBNAILS */
function showThumbs() {
    const thumbs = $('thumbs');
    thumbs.innerHTML = '';
    const eye = $('eye').files[0], nail = $('nail').files[0];
    [eye, nail].forEach(file => {
        if (file) {
            const img = document.createElement('img');
            img.className = 'thumb';
            img.src = URL.createObjectURL(file);
            thumbs.appendChild(img);
        }
    });
}

/* COLOR-CODED ANIMATED HB METER */
function drawHBMeter(avg, sev) {
    const canvas = $('hbChart');
    const ctx = canvas.getContext('2d');
    const radius = canvas.width / 2 - 10;
    const x = canvas.width / 2;
    const y = canvas.height / 2;

    let color = '#16a34a'; // green
    switch (sev.toLowerCase()) {
        case 'mild': color = '#f59e0b'; break;
        case 'moderate': color = '#f97316'; break;
        case 'severe': color = '#dc2626'; break;
    }

    let current = 0;
    const maxHB = 20;
    const step = avg / 50;

    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Background circle
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = '#eee';
        ctx.lineWidth = 20;
        ctx.stroke();

        // Foreground arc
        const angle = (current / maxHB) * 2 * Math.PI;
        ctx.beginPath();
        ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + angle, false);
        ctx.strokeStyle = color;
        ctx.lineWidth = 20;
        ctx.stroke();

        // Text
        ctx.font = '20px Arial';
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(current.toFixed(1) + ' g/dL', x, y);

        if (current < avg) {
            current += step;
            requestAnimationFrame(animate);
        }
    }
    animate();
}

/* SHOW HB SUGGESTIONS WITH FOODS */
function showSuggestions(avg, sev) {
    const div = $('hb-suggestions');
    let title = '', foods = [], cls = '';

    switch (sev.toLowerCase()) {
        case 'normal':
            title = "✅ Your HB is normal!";
            foods = ["🥬 Spinach", "🥩 Lean Meat", "🫘 Beans", "🍊 Vitamin C Fruits"];
            cls = 'normal';
            break;
        case 'mild':
            title = "🟡 Mild anemia. Increase iron intake!";
            foods = ["🥬 Spinach", "🥕 Beetroot", "🫘 Lentils", "🥚 Eggs", "🥩 Red Meat", "🍊 Oranges"];
            cls = 'mild';
            break;
        case 'moderate':
            title = "🟠 Moderate anemia. Consider supplements!";
            foods = ["🥬 Spinach", "🫘 Beans", "🥩 Liver", "🥩 Lean Red Meat", "🌾 Fortified Cereals", "🍓 Vitamin C Fruits"];
            cls = 'moderate';
            break;
        case 'severe':
            title = "🔴 Severe anemia. Seek medical attention!";
            foods = ["🥩 Liver", "🥩 Red Meat", "🥬 Leafy Greens", "🫘 Legumes", "🍊 Citrus Fruits"];
            cls = 'severe';
            break;
        default:
            title = "⚠️ Use lab tests for accurate diagnosis.";
            foods = [];
            cls = 'severe';
    }

    div.innerHTML = `<strong>${title}</strong>
                     <div class="food-suggestions">${foods.map(f => `<span>${f}</span>`).join('')}</div>`;
    div.className = 'card ' + cls;
}

/* HISTORY */
$('btn-history').onclick = async () => {
    const list = $('history-list');
    list.classList.toggle('hidden');
    const r = await api('history');
    if (!r.ok) return;
    list.innerHTML = '';
    r.history.forEach(e => {
        const date = new Date(e.time || Date.now()).toLocaleString();
        const div = document.createElement('div');
        div.className = 'entry';
        div.innerHTML = `<strong>${e.severity}</strong> — Avg HB ${e.avg_hb}<br><small>${date}</small>`;
        list.appendChild(div);
    });
};

/* DOWNLOAD REPORT */
$('download-report').onclick = () => {
    if (!latestResult) { alert("No report available"); return; }
    const name = $('patient-name').value || "Unknown";
    const age = $('patient-age').value || "-";
    const gender = $('patient-gender').value || "-";
    const text = `🩺 ANEMIA REPORT
----------------------------
Patient: ${name}
Age: ${age}
Gender: ${gender}

Severity: ${latestResult.severity}
Average HB: ${latestResult.avg_hb}

Suggestions: ${$('hb-suggestions').textContent}

Generated: ${new Date().toLocaleString()}`;
    const blob = new Blob([text], { type: "text/plain" });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = "anemia_report.txt";
    a.click();
};

/* CHATBOT */
$('chat-send').onclick = () => {
    const q = $('chat-input').value.trim();
    if (!q) return;
    appendChat("You: " + q);
    appendChat("Bot: " + answer(q));
    $('chat-input').value = '';
};

function appendChat(msg) {
    const div = document.createElement('div');
    div.textContent = msg;
    const log = $('chat-log');
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
}

function answer(q) {
    q = q.toLowerCase();
    if (q.includes('food')) return "🥗 Eat spinach, beetroot, dates, and iron-rich foods.";
    if (q.includes('symptom')) return "😴 Common symptoms: fatigue, pale skin, dizziness.";
    if (q.includes('hb')) return "🩸 Normal HB: 12–15 g/dL (women), 13–17 g/dL (men).";
    return "⚠️ Consult a healthcare professional for accurate diagnosis.";
}
