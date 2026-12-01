// Qualquer parte do seu app pode usar este serviço
export async function runSegmentation(
    imageDataUrl: string,
    markerDataUrl: string
): Promise<string> {
    // helper pra converter DataURL → Blob
    function dataURLtoBlob(dataurl: string): Blob {
        const [header, b64] = dataurl.split(",");
        const mime = header.match(/:(.*?);/)![1];
        const bin = atob(b64);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mime });
    }

    const form = new FormData();
    form.append("image", dataURLtoBlob(imageDataUrl), "image.png");
    form.append("marker", dataURLtoBlob(markerDataUrl), "marker.png");

    // post pro Flask com CORS habilitado
    const res = await fetch("http://127.0.0.1:5000/segment", {
        method: "POST",
        body: form,
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const blob = await res.blob();
    // devolve como DataURL pra overlay
    return URL.createObjectURL(blob);
}
