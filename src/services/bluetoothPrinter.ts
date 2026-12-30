// Web Bluetooth BLE ESC/POS Thermal Printer manager (58mm)

const KNOWN_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

interface BLECharacteristicLike {
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
  writeValue?: (data: BufferSource) => Promise<void>;
  writeValueWithResponse?: (data: BufferSource) => Promise<void>;
}

interface BLEServiceLike {
  getCharacteristics: () => Promise<BLECharacteristicLike[]>;
}

interface BLEGattServerLike {
  connected: boolean;
  connect: () => Promise<BLEGattServerLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BLEServiceLike[]>;
  getPrimaryService: (uuid: string) => Promise<BLEServiceLike>;
}

interface BLEDeviceLike {
  id: string;
  name?: string;
  gatt?: BLEGattServerLike;
  addEventListener: (event: string, listener: () => void) => void;
}

interface NavigatorBluetoothLike {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
  }) => Promise<BLEDeviceLike>;
}

export interface PrinterConnectionState {
  connected: boolean;
  deviceName: string | null;
}

type StateListener = (state: PrinterConnectionState) => void;

class BluetoothPrinterService {
  private device: BLEDeviceLike | null = null;
  private characteristic: BLECharacteristicLike | null = null;
  private listeners = new Set<StateListener>();

  isSupported(): boolean {
    if (typeof navigator === 'undefined') return false;
    const bt = (navigator as Navigator & {bluetooth?: NavigatorBluetoothLike}).bluetooth;
    return Boolean(bt && typeof bt.requestDevice === 'function');
  }

  getState(): PrinterConnectionState {
    return {
      connected: Boolean(this.device?.gatt?.connected && this.characteristic),
      deviceName: this.device?.name || null,
    };
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }

  async connect(): Promise<PrinterConnectionState> {
    if (!this.isSupported()) {
      throw new Error(
        'Este navegador não suporta Web Bluetooth. Use a opção de PDF para partilhar ou imprimir.',
      );
    }

    const bt = (navigator as Navigator & {bluetooth: NavigatorBluetoothLike}).bluetooth;

    let device: BLEDeviceLike;
    try {
      device = await bt.requestDevice({
        acceptAllDevices: true,
        optionalServices: KNOWN_PRINTER_SERVICES,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('cancel')) {
        throw new Error('Ligação Bluetooth cancelada.');
      }
      throw new Error('Não foi possível procurar impressoras Bluetooth neste aparelho.');
    }

    if (!device.gatt) {
      throw new Error('A impressora selecionada não suporta GATT BLE.');
    }

    const server = await device.gatt.connect();
    let writableChar: BLECharacteristicLike | null = null;

    // Try primary services discovery first, then fallback to known UUIDs
    try {
      const services = await server.getPrimaryServices();
      for (const service of services) {
        const chars = await service.getCharacteristics();
        const found = chars.find(
          (c) => c.properties.writeWithoutResponse || c.properties.write,
        );
        if (found) {
          writableChar = found;
          break;
        }
      }
    } catch {
      for (const uuid of KNOWN_PRINTER_SERVICES) {
        try {
          const service = await server.getPrimaryService(uuid);
          const chars = await service.getCharacteristics();
          const found = chars.find(
            (c) => c.properties.writeWithoutResponse || c.properties.write,
          );
          if (found) {
            writableChar = found;
            break;
          }
        } catch {
          // Try next known UUID
        }
      }
    }

    if (!writableChar) {
      server.disconnect();
      throw new Error(
        'Não foi encontrada uma característica de escrita ESC/POS nesta impressora.',
      );
    }

    device.addEventListener('gattserverdisconnected', () => {
      this.characteristic = null;
      this.emit();
    });

    this.device = device;
    this.characteristic = writableChar;
    this.emit();
    return this.getState();
  }

  disconnect() {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.characteristic = null;
    this.emit();
  }

  async writeBytes(
    data: Uint8Array,
    options?: {chunkDelayMs?: number},
  ): Promise<void> {
    if (!this.device?.gatt?.connected || !this.characteristic) {
      await this.connect();
    }

    const char = this.characteristic;
    if (!char) {
      throw new Error('Impressora Bluetooth não ligada.');
    }

    const delayMs = options?.chunkDelayMs ?? 18;

    // Send in conservative 20-byte chunks for Android 8 BLE compatibility
    const chunkSize = 20;
    for (let offset = 0; offset < data.length; offset += chunkSize) {
      const slice = data.slice(offset, offset + chunkSize);
      if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
        await char.writeValueWithoutResponse(slice);
        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      } else if (char.writeValueWithResponse) {
        await char.writeValueWithResponse(slice);
        await new Promise((resolve) => setTimeout(resolve, Math.min(delayMs, 4)));
      } else if (char.writeValue) {
        await char.writeValue(slice);
        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      } else {
        throw new Error('A característica BLE não suporta escrita.');
      }
    }
  }
}

export const bluetoothPrinter = new BluetoothPrinterService();
