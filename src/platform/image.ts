const MAX_SIDE = 960
const QUALITY = 0.8

/** Уменьшает выбранную картинку и отдаёт её как JPEG data URL, чтобы поместилась в хранилище. */
export async function shrinkImage(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Не картинка')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Нет canvas')
    // В JPEG нет прозрачности: без подложки прозрачные места стали бы чёрными.
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', QUALITY)
  } finally {
    URL.revokeObjectURL(url)
  }
}
