async function startCamera() {
if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
console.error("Camera API not supported in this browser.");

return;
}

try {
const stream = await navigator.mediaDevices.getUserMedia({
video: {
facingMode: 'user',
width: { ideal: 1280 },
height: { ideal: 720 }
},
audio: false
});

const videoElement = document.getElementById('camera');
videoElement.srcObject = stream;
await videoElement.play();
} catch (error) {
console.error("Error accessing camera:", error);
alert("امکان دسترسی به دوربین وجود ندارد.");
}
}
