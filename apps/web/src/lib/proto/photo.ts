/**
 * Reduce una foto a un cuadrado de `size` px y la devuelve como data URL (JPEG).
 * En producción la foto se sube a MinIO/S3 y aquí solo se guarda la URL.
 */
export function readPhoto(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error("No se pudo leer la imagen"))
      img.onload = () => {
        const side = Math.min(img.width, img.height)
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
        resolve(canvas.toDataURL("image/jpeg", 0.82))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}
