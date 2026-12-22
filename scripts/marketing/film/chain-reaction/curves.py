"""The one curve this kit needs that Blender's own Python, with NumPy alone, does not have."""

import numpy as np


def pchip(x, y, at):
    """A smooth curve through points that never overshoots them."""
    h, d = np.diff(x), np.diff(y) / np.diff(x)
    m = np.zeros(len(x))
    flat = d[:-1] * d[1:] <= 0
    a, b = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        m[1:-1] = np.where(flat, 0, (a + b) / (a / d[:-1] + b / d[1:]))
    i = np.clip(np.searchsorted(x, at, "right") - 1, 0, len(x) - 2)
    u = (at - x[i]) / h[i]
    return (
        y[i] * (2 * u**3 - 3 * u**2 + 1) + h[i] * m[i] * (u**3 - 2 * u**2 + u)
        + y[i + 1] * (3 * u**2 - 2 * u**3) + h[i] * m[i + 1] * (u**3 - u**2)
    )
