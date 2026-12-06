const MAX_SIDE = 960
/** Качество понижается, пока картинка не уложится в MAX_LENGTH символов. */
const QUALITIES = [0.7, 0.55, 0.4, 0.25]
const MAX_LENGTH = 120_000

/** Уменьшает выбранную картинку и отдаёт её как JPEG data URL, чтобы поместилась в хранилище. */
export async function shrinkImage(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Не картинка')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    // SVG без width и height не имеет своих размеров: рисуем в квадрат.
    const width = image.naturalWidth || MAX_SIDE
    const height = image.naturalHeight || MAX_SIDE
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Нет canvas')
    // В JPEG нет прозрачности: без подложки прозрачные места стали бы чёрными.
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    let result = ''
    for (const quality of QUALITIES) {
      result = canvas.toDataURL('image/jpeg', quality)
      if (result.length <= MAX_LENGTH) break
    }
    return result
  } finally {
    URL.revokeObjectURL(url)
  }
}
