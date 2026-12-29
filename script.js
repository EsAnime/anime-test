[29/12/2026 2.01] علی M: const video = document.querySelector("video");
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");

const msgEl = document.getElementById("msg");
const stylesEl = document.getElementById("styles");
const flipBtn = document.getElementById("flip");
const nightBtn = document.getElementById("night");
const qualityBtn = document.getElementById("quality");
const torchBtn = document.getElementById("torch");
const snapBtn = document.getElementById("snap");
const recBtn = document.getElementById("rec");

const MODEL_CONFIGS = [
{ id: "animegan2-v2", label: "AnimeGANv2", url: "https://huggingface.co/spaces/onnx-community/animegan2-onnx/resolve/main/model.onnx" },
{ id: "off", label: "بدون فیلتر", url: null }
];

let currentStream = null;
let facingMode = "environment";
let nightMode = false;
let highQuality = true;
let torchOn = false;
let activeModelId = "off";
let session = null;
let inputName = null;
let isBusy = false;
let recorder = null;
let recordedChunks = [];

function setMsg(text) {
msgEl.textContent = text;
}

function renderStyleButtons() {
stylesEl.innerHTML = "";
MODEL_CONFIGS.forEach((cfg) => {
const btn = document.createElement("button");
btn.textContent = cfg.label;
if (cfg.id === activeModelId) btn.classList.add("active");
btn.addEventListener("click", () => selectModel(cfg));
stylesEl.appendChild(btn);
});
}

async function selectModel(cfg) {
activeModelId = cfg.id;
renderStyleButtons();

if (!cfg.url) {
    session = null;
    setMsg("فیلتر خاموش شد.");
    return;
}

if (typeof ort === "undefined") {
    setMsg("کتابخانه onnxruntime-web بارگذاری نشده است.");
    return;
}

try {
    setMsg("در حال بارگذاری مدل...");
    session = await ort.InferenceSession.create(cfg.url, {
        executionProviders: ["wasm"]
    });
    inputName = session.inputNames[0];
    setMsg(`مدل ${cfg.label} آماده شد.`);
} catch (err) {
    session = null;
    setMsg("خطا در بارگذاری مدل (نشانی مدل را بررسی کنید).");
}
}

async function startCamera() {
if (currentStream) {
currentStream.getTracks().forEach((t) => t.stop());
}

const scale = highQuality ? 1 : 0.6;
const width = Math.round(1280 * scale);
const height = Math.round(720 * scale);

try {
    currentStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: width }, height: { ideal: height } },
        audio: false
    });
    video.srcObject = currentStream;
    await video.play();
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    setMsg("دوربین فعال شد.");
} catch (err) {
    setMsg("دسترسی به دوربین ممکن نشد.");
}
}

function imageDataToTensor(imgData, w, h) {
const data = new Float32Array(1 * 3 * h * w);
const src = imgData.data;
const planeSize = h * w;

for (let i = 0; i < planeSize; i++) {
    const idx = i * 4;
    data[i] = src[idx] / 127.5 - 1;
    data[planeSize + i] = src[idx + 1] / 127.5 - 1;
    data[2 * planeSize + i] = src[idx + 2] / 127.5 - 1;
}
return new ort.Tensor("float32", data, [1, 3, h, w]);
}

function tensorToImageData(tensor, w, h) {
const out = ctx.createImageData(w, h);
const dst = out.data;
const src = tensor.data;
const planeSize = h * w;

for (let i = 0; i < planeSize; i++) {
    const r = Math.max(0, Math.min(255, (src[i] + 1) * 127.5));
    const g = Math.max(0, Math.min(255, (src[planeSize + i] + 1) * 127.5));
    const b = Math.max(0, Math.min(255, (src[2 * planeSize + i] + 1) * 127.5));
    const idx = i * 4;
    dst[idx] = r;
    dst[idx + 1] = g;
    dst[idx + 2] = b;
    dst[idx + 3] = 255;
}
return out;
}

async function renderLoop() {
if (video.readyState >= 2) {
const w = highQuality ? Math.min(video.videoWidth || 640, 512) : 256;
const h = Math.max(1, Math.round((w * (video.videoHeight  480)) / (video.videoWidth  640)));

    if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
    }

    ctx.save();
    ctx.filter = nightMode ? "brightness(1.35) contrast(1.15)" : "none";
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();
[29/12/2026 2.01] علی M: if (session && inputName && !isBusy) {
        isBusy = true;
        try {
            const frame = ctx.getImageData(0, 0, w, h);
            const tensor = imageDataToTensor(frame, w, h);
            const results = await session.run({ [inputName]: tensor });
            const firstKey = session.outputNames[0];
            const outTensor = results[firstKey];
            if (outTensor && outTensor.data.length === w * h * 3) {
                const outImg = tensorToImageData(outTensor, w, h);
                ctx.putImageData(outImg, 0, 0);
            }
        } catch (_) {
            // در صورت تطابق نداشتن ابعاد مدل، فریم خام نمایش داده می‌شود
        } finally {
            isBusy = false;
        }
    }
}
requestAnimationFrame(renderLoop);
}

flipBtn.addEventListener("click", async () => {
facingMode = facingMode === "environment" ? "user" : "environment";
await startCamera();
});

nightBtn.addEventListener("click", () => {
nightMode = !nightMode;
nightBtn.classList.toggle("active", nightMode);
});

qualityBtn.addEventListener("click", async () => {
highQuality = !highQuality;
qualityBtn.textContent = highQuality ? "Quality: High" : "Quality: Low";
await startCamera();
});

torchBtn.addEventListener("click", async () => {
const track = currentStream?.getVideoTracks()?.[0];
if (!track || !track.getCapabilities) {
setMsg("چراغ‌قوه روی این دستگاه پشتیبانی نمی‌شود.");
return;
}
const caps = track.getCapabilities();
if (!caps.torch) {
setMsg("دوربین فعلی چراغ‌قوه ندارد.");
return;
}
torchOn = !torchOn;
await track.applyConstraints({ advanced: [{ torch: torchOn }] });
torchBtn.classList.toggle("active", torchOn);
});

snapBtn.addEventListener("click", () => {
const link = document.createElement("a");
link.download = anime-snap-${Date.now()}.png;
link.href = canvas.toDataURL("image/png");
link.click();
setMsg("عکس ذخیره شد.");
});

recBtn.addEventListener("click", () => {
if (recorder && recorder.state === "recording") {
recorder.stop();
recBtn.textContent = "Record";
recBtn.classList.remove("active");
return;
}

const stream = canvas.captureStream(24);
recordedChunks = [];
recorder = new MediaRecorder(stream);
recorder.ondataavailable = (e) => {
    if (e.data.size > 0) recordedChunks.push(e.data);
};
recorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = anime-video-${Date.now()}.webm;
    link.href = url;
    link.click();
    setMsg("ویدیو ذخیره شد.");
};
recorder.start();
recBtn.textContent = "Stop";
recBtn.classList.add("active");
setMsg("در حال ضبط...");
});

renderStyleButtons();
startCamera().then(() => requestAnimationFrame(renderLoop));
