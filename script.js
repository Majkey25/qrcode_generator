document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("qr-form");
    const generateBtn = document.getElementById("generate-btn");
    const downloadBtn = document.getElementById("download-btn");
    const svgDownloadBtn = document.getElementById("download-svg-btn");
    const qrContainer = document.getElementById("qrcode");
    const emptyState = document.getElementById("empty-state");
    const statusMessage = document.getElementById("status-message");
    const errorMessage = document.getElementById("form-error");
    const inputData = document.getElementById("qr-data");
    const dotColor = document.getElementById("dot-color");
    const cornerColor = document.getElementById("corner-color");
    const bgColor = document.getElementById("bg-color");
    const dotStyle = document.getElementById("dot-style");
    const cornerStyle = document.getElementById("corner-style");
    const logoUpload = document.getElementById("logo-upload");
    const logoControl = document.querySelector(".file-control");
    const logoFileName = document.getElementById("logo-file-name");
    const removeLogo = document.querySelector(".remove-logo");
    const colorInputs = [dotColor, cornerColor, bgColor];
    document.getElementById("year").textContent = new Date().getFullYear();

    let generationId = 0;
    let invalidControl;
    let qrCode;

    const showError = (message, control, anchor = generateBtn) => {
        invalidControl = control;
        if (invalidControl) {
            invalidControl.setAttribute("aria-describedby", "form-error");
            invalidControl.setAttribute("aria-invalid", "true");
        }
        anchor.insertAdjacentElement("afterend", errorMessage);
        errorMessage.textContent = message;
        errorMessage.hidden = false;
    };

    const clearError = () => {
        if (invalidControl) {
            invalidControl.removeAttribute("aria-describedby");
            invalidControl.removeAttribute("aria-invalid");
            invalidControl = undefined;
        }
        errorMessage.textContent = "";
        errorMessage.hidden = true;
    };

    const resetPreview = () => {
        qrCode = undefined;
        qrContainer.replaceChildren(emptyState);
        qrContainer.setAttribute("aria-label", "QR code preview. No QR code generated yet.");
        downloadBtn.disabled = true;
        svgDownloadBtn.disabled = true;
        statusMessage.textContent = "";
    };

    const encodeData = (text) => {
        // Version 40 at the library's default error correction level Q.
        if (text.length > 3993) return null;
        if (/^\d+$/.test(text)) return text;
        if (/^[0-9A-Z $%*+\-./:]+$/.test(text)) return text.length <= 2420 ? text : null;

        // qr-code-styling 1.9.2 takes just the low byte of each character in Byte mode.
        const bytes = new TextEncoder().encode(text);
        return bytes.length <= 1663 ? String.fromCharCode(...bytes) : null;
    };

    const readLogo = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => {
            if (typeof reader.result === "string") {
                resolve(reader.result);
            } else {
                reject(new Error("Logo could not be read."));
            }
        }, { once: true });
        reader.addEventListener("error", () => reject(new Error("Logo could not be read.")), { once: true });
        reader.addEventListener("abort", () => reject(new Error("Logo selection was cancelled.")), { once: true });
        reader.readAsDataURL(file);
    });

    const loadImage = (source) => new Promise((resolve, reject) => {
        const image = new Image();
        image.addEventListener("load", () => resolve(image), { once: true });
        image.addEventListener("error", () => reject(new Error("Image could not be loaded.")), { once: true });
        image.src = source;
    });

    const invalidatePreview = () => {
        if (!errorMessage.hidden) clearError();
        if (!qrCode && !generateBtn.disabled) return;
        generationId++;
        generateBtn.disabled = false;
        resetPreview();
    };

    form.addEventListener("input", invalidatePreview);

    colorInputs.forEach((input) => {
        input.addEventListener("input", () => {
            input.nextElementSibling.textContent = input.value.toUpperCase();
        });
    });

    const updateLogo = () => {
        const file = logoUpload.files[0];
        logoFileName.textContent = file?.name || "No file chosen";
        removeLogo.hidden = !file;
    };

    logoUpload.addEventListener("change", updateLogo);
    removeLogo.addEventListener("click", () => {
        logoUpload.value = "";
        updateLogo();
        invalidatePreview();
        logoUpload.focus();
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearError();
        const requestId = ++generationId;
        resetPreview();

        const text = inputData.value.trim();
        if (!text) {
            showError("Enter text or a URL to generate a QR code.", inputData, inputData);
            inputData.focus();
            return;
        }
        const data = encodeData(text);
        if (!data) {
            showError("This text is too long for one QR code. Shorten it and try again.", inputData, inputData);
            inputData.focus();
            return;
        }

        const invisible = [dotColor, cornerColor].find((color) => color.value === bgColor.value);
        if (invisible) {
            const part = invisible === dotColor ? "dots" : "corners";
            showError(`Choose a different color for the ${part} or background.`, invisible, invisible.parentElement);
            invisible.focus();
            return;
        }

        const file = logoUpload.files[0];
        if (file && (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024)) {
            showError("Choose an image smaller than 2 MB.", logoUpload, logoControl);
            logoUpload.focus();
            return;
        }

        generateBtn.disabled = true;
        const options = {
            dotColor: dotColor.value,
            cornerColor: cornerColor.value,
            backgroundColor: bgColor.value,
            dotStyle: dotStyle.value,
            cornerStyle: cornerStyle.value,
        };

        try {
            if (typeof QRCodeStyling !== "function") {
                throw new Error("QR library failed to load.");
            }
            let logo;
            try {
                logo = file ? await readLogo(file) : undefined;
                if (logo) {
                    const image = await loadImage(logo);
                    // An SVG can load successfully but have no drawable area.
                    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Logo has no area.");
                }
            } catch {
                if (requestId !== generationId) return;
                resetPreview();
                showError("Choose a valid image file.", logoUpload, logoControl);
                logoUpload.focus();
                return;
            }
            if (requestId !== generationId) return;

            const nextQrCode = new QRCodeStyling({
                width: 2048,
                height: 2048,
                type: "svg",
                data,
                image: logo,
                margin: 136,
                dotsOptions: {
                    color: options.dotColor,
                    type: options.dotStyle,
                },
                cornersSquareOptions: {
                    color: options.cornerColor,
                    type: options.cornerStyle,
                },
                cornersDotOptions: {
                    color: options.cornerColor,
                    type: options.cornerStyle,
                },
                backgroundOptions: {
                    color: options.backgroundColor,
                },
            });

            const svg = await nextQrCode.getRawData("svg");
            if (requestId !== generationId) return;
            if (!svg?.size) {
                throw new Error("QR preview could not be rendered.");
            }
            qrContainer.replaceChildren();
            nextQrCode.append(qrContainer);
            qrCode = { svg };
            qrContainer.setAttribute("aria-label", "Generated QR code preview.");
            downloadBtn.disabled = false;
            svgDownloadBtn.disabled = false;
            statusMessage.textContent = "QR code generated. High-resolution download is ready.";
            if ([inputData, generateBtn, document.body].includes(document.activeElement)) {
                downloadBtn.focus();
            }
        } catch (error) {
            if (requestId !== generationId) return;
            resetPreview();
            showError("QR code could not be generated. Try again.");
            console.error(error);
        } finally {
            if (requestId === generationId) {
                generateBtn.disabled = false;
            }
        }
    });

    const renderPng = async (svg) => {
        const url = URL.createObjectURL(svg);
        try {
            const image = await loadImage(url);
            const canvas = document.createElement("canvas");
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext("2d").drawImage(image, 0, 0);
            return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        } finally {
            URL.revokeObjectURL(url);
        }
    };

    const downloadQr = async (extension, button) => {
        const source = qrCode;
        if (!source) return;

        const hadFocus = document.activeElement === button;
        clearError();
        button.disabled = true;
        try {
            if (extension === "png" && !source.png) {
                const png = await renderPng(source.svg);
                if (source !== qrCode) return;
                if (!png?.size) throw new Error("QR image is empty.");
                source.png = png;
            }

            const link = document.createElement("a");
            link.download = `qrcode.${extension}`;
            link.href = URL.createObjectURL(source[extension]);
            try {
                link.click();
            } finally {
                setTimeout(() => URL.revokeObjectURL(link.href), 0);
            }
        } catch (error) {
            if (source !== qrCode) return;
            showError("QR code could not be downloaded. Try again.", undefined, button);
            console.error(error);
        } finally {
            if (source === qrCode) {
                button.disabled = false;
                if (hadFocus && document.activeElement === document.body) button.focus();
            }
        }
    };

    downloadBtn.addEventListener("click", () => downloadQr("png", downloadBtn));
    svgDownloadBtn.addEventListener("click", () => downloadQr("svg", svgDownloadBtn));
});
