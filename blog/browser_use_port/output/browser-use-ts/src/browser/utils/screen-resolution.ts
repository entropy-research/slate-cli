import * as os from 'os';

export interface ScreenResolution {
  width: number;
  height: number;
}

export interface WindowAdjustments {
  x: number;
  y: number;
}

export function getScreenResolution(): ScreenResolution {
  const platform = os.platform();

  if (platform === 'darwin') {
    // macOS
    try {
      // Note: This would require a native module in Node.js
      // For now, return common macOS resolution
      console.warn('Native screen resolution detection not available in Node.js, using default');
      return { width: 2560, height: 1664 };
    } catch (error) {
      console.error(`Error retrieving macOS screen resolution: ${error}`);
      return { width: 2560, height: 1664 };
    }
  } else {
    // Windows & Linux
    try {
      // Note: This would require a native module like 'screen-resolution'
      // For now, return common resolutions
      console.warn('Native screen resolution detection not available in Node.js, using default');
      
      if (platform === 'win32') {
        return { width: 1920, height: 1080 };
      } else {
        return { width: 1920, height: 1080 };
      }
    } catch (error) {
      console.error(`Error retrieving screen resolution: ${error}`);
      return { width: 1920, height: 1080 };
    }
  }
}

export function getWindowAdjustments(): WindowAdjustments {
  const platform = os.platform();

  if (platform === 'darwin') {
    // macOS has a small title bar, no border
    return { x: -4, y: 24 };
  } else if (platform === 'win32') {
    // Windows has a border on the left
    return { x: -8, y: 0 };
  } else {
    // Linux
    return { x: 0, y: 0 };
  }
}