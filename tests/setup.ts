import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// «Сейчас» для всех тестов: афиша прячет прошедшие события, а даты в моках фиксированы.
beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-07T12:00:00+05:00'))
})

afterEach(cleanup)
