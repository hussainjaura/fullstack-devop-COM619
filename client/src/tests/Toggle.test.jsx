// week 9 lab task 2 but on our own component:
// the lab tests a Button, our closest one is the Toggle on the preferences card:
// it takes a label and an onChange so it works the same way:

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Toggle from '../components/Toggle.jsx'

describe('Toggle', () => {
  it('renders', () => {
    // onChange does nothing here, we only care that it shows up:
    render(<Toggle label="Dark mode" checked={false} onChange={() => {}} />)

    // its a button with role switch so we look for the switch not a button:
    expect(screen.getByRole('switch')).toBeInTheDocument()
  })

  it('uses the label we give it', () => {
    render(<Toggle label="Dark mode" checked={false} onChange={() => {}} />)

    // the label goes on aria-label so it ends up as the switch's name:
    expect(screen.getByRole('switch', { name: 'Dark mode' })).toBeInTheDocument()
  })

  it('shows if its on or off', () => {
    render(<Toggle label="Dark mode" checked={true} onChange={() => {}} />)

    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  })

  // this is the "slightly better" one from the lab, using a mock function:
  // jest.fn() in the lab is vi.fn() in vitest, same thing:
  it('calls onChange with the opposite value when clicked', async () => {
    // ARRANGE
    const user = userEvent.setup()
    const handleChangeMock = vi.fn()
    render(<Toggle label="Dark mode" checked={false} onChange={handleChangeMock} />)

    // ACT
    await user.click(screen.getByRole('switch'))

    // ASSERT: clicked once and it was off so it should ask to turn on (true):
    expect(handleChangeMock).toHaveBeenCalledTimes(1)
    expect(handleChangeMock).toHaveBeenCalledWith(true)
  })

  // same again but the other way round, if its already on it should ask to turn off:
  it('asks to turn off when it is already on', async () => {
    const handleChangeMock = vi.fn()
    render(<Toggle label="Dark mode" checked={true} onChange={handleChangeMock} />)
    await userEvent.setup().click(screen.getByRole('switch'))
    expect(handleChangeMock).toHaveBeenCalledWith(false)
  })
})
