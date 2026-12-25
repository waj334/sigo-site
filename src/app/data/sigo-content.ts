export type ArchFilter = 'all' | 'arm' | 'riscv' | 'xtensa';

export interface CodeExample {
  id: string;
  label: string;
  badge: string;
  filename: string;
  targetFile: string;
  description: string;
  command: string;
  code: string;
  targetYaml: string;
}

export interface FeatureCard {
  id: string;
  icon: string;
  title: string;
  badge?: string;
  summary: string;
  highlights: string[];
}

export interface ArchFamily {
  id: Exclude<ArchFilter, 'all'>;
  name: string;
  tagline: string;
  targets: { label: string; detail: string }[];
  notes: string;
}

export interface BoardEntry {
  name: string;
  vendor: string;
  pkg: string;
  mcu: string;
  cpus: string[];
  archs: Exclude<ArchFilter, 'all'>[];
  features: string;
}

export interface WorkflowTab {
  id: string;
  label: string;
  subtitle: string;
  command: string;
  output: string;
}

export interface RepoCard {
  name: string;
  modulePath: string;
  url: string;
  tag: string;
  description: string;
}

export interface PipelineStage {
  step: string;
  icon: string;
  title: string;
  subtitle: string;
  detail: string;
}

export const PIPELINE_STAGES: PipelineStage[] = [
  {
    step: '01',
    icon: 'code',
    title: 'Go 1.26 Source',
    subtitle: 'Idiomatic Go + //sigo:*',
    detail: 'Goroutines, channels, generics, closures, range-over-func, CGo, and hardware directives.',
  },
  {
    step: '02',
    icon: 'account_tree',
    title: 'SSA Frontend',
    subtitle: 'Type-checked AST → GoIR',
    detail: 'Builds typed SSA directly from Go packages with target-aware layout and zero-cost generic HALs.',
  },
  {
    step: '03',
    icon: 'tune',
    title: 'GoIR (MLIR)',
    subtitle: 'Custom MLIR Dialect',
    detail: 'Escape analysis, static literal promotion, global DCE, MPU nilguard, and freestanding verification.',
  },
  {
    step: '04',
    icon: 'developer_board',
    title: 'LLVM 23 + LLD',
    subtitle: 'Bundled Cross Toolchain',
    detail: 'Emits tight machine code linked with picolibc, compiler-rt, lwIP, and Mbed TLS sysroots.',
  },
  {
    step: '05',
    icon: 'memory',
    title: 'Firmware Image',
    subtitle: '.elf · .bin · .hex · .uf2',
    detail: 'Embeds .sigo.target metadata for automatic flashing, size reporting, and goroutine-aware debugging.',
  },
];

export const CODE_EXAMPLES: CodeExample[] = [
  {
    id: 'qemu',
    label: 'Goroutines (QEMU)',
    badge: 'Zero Hardware',
    filename: 'main.go',
    targetFile: 'target.yaml',
    description:
      'Run real bare-metal goroutines and channels on an emulated ARM Cortex-M7 with semihosting output.',
    command: 'sigoc flash .',
    code: `package main

import (
\t"fmt"

\t_ "pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an500"
)

func main() {
\tch := make(chan string, 1)
\tgo func() {
\t\tch <- "Hello from a bare-metal SiGo goroutine!"
\t}()
\tfmt.Println(<-ch)
}`,
    targetYaml: `cpu: mps2an500
float: hardfp
stackSize: 16384`,
  },
  {
    id: 'board',
    label: 'RP2350 Board',
    badge: 'ARM or RISC-V',
    filename: 'main.go',
    targetFile: 'target.yaml',
    description:
      'One board package, two architectures. Switch between dual Cortex-M33 and Hazard3 RISC-V by changing cpu.',
    command: 'sigoc flash .',
    code: `package main

import (
\t"time"

\t"pkg.si-go.dev/board/pimoroni/plasma2350w"
\t"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/pin"
)

func main() {
\tled := plasma2350w.LEDGreen
\tled.SetMode(pin.Output)
\tfor {
\t\tled.Toggle()
\t\ttime.Sleep(500 * time.Millisecond)
\t}
}`,
    targetYaml: `cpu: rp2350-riscv   # or rp2350 for Cortex-M33
float: softfp       # hardfp on Cortex-M33
opt: z
output: build/blinky.elf
flash:
  programmer: uf2`,
  },
  {
    id: 'lowlevel',
    label: 'ISR & Inline ASM',
    badge: 'Bare-Metal Control',
    filename: 'irq.go',
    targetFile: 'target.yaml',
    description:
      'Direct hardware control with linker sections, aligned DMA data, interrupt handlers, volatile MMIO, and checked inline assembly.',
    command: 'sigoc build --size -o firmware.elf .',
    code: `package main

import (
\t"asm"
\t"asm/register"
\t"volatile"
)

//sigo:section .qspi_flash
//sigo:align 32
var lut = [256]uint32{0x01, 0x02, 0x04}

//sigo:interrupt TIM2_IRQHandler
func tim2ISR() {
\tvolatile.StoreUint32(tim2SR, 0)
\tasm.Inline("dsb sy", asm.Clobber(register.Memory))
}

//sigo:stacksize 8192
func startWorker() {
\tgo runProtocol()
}`,
    targetYaml: `cpu: stm32h747xi
float: hardfp
debug: true
stackSize: 32768
flash:
  programmer: jlink
  speed: 4000`,
  },
  {
    id: 'test',
    label: 'On-Target Tests',
    badge: 'sigoc test',
    filename: 'channel_test.go',
    targetFile: 'target.yaml',
    description:
      'Write standard Go *_test.go suites and execute them on an emulated Cortex-M7 in QEMU or directly on physical hardware.',
    command: 'sigoc test -v --run TestChannel ./...',
    code: `package main

import "testing"

func TestChannelRoundTrip(t *testing.T) {
\tch := make(chan int, 1)
\tgo func() {
\t\tch <- 42
\t}()
\tif got := <-ch; got != 42 {
\t\tt.Fatalf("got %d, want 42", got)
\t}
}`,
    targetYaml: `# Default QEMU Cortex-M7 runner requires no hardware.
# Add --on-hardware to run directly on your connected board.
cpu: mps2an500
float: hardfp`,
  },
];

export const FEATURES: FeatureCard[] = [
  {
    id: 'concurrency',
    icon: 'hub',
    title: 'Real Go Concurrency on MCUs',
    summary:
      'Write idiomatic concurrent firmware with goroutines, channels, select, pull iterators, and multi-core SMP scheduling on dual-core chips like RP2040 and RP2350.',
    highlights: [
      'Per-goroutine stack sizing via //sigo:stacksize',
      'Dual-core SMP & mixed Arm + RISC-V AMP on RP2350',
      'ISR-safe atomic, critical section, and event.Signal primitives',
    ],
  },
  {
    id: 'hardware',
    icon: 'memory',
    title: 'Hardware-First Language Extensions',
    summary:
      'Drop down to the metal without leaving Go. Control ELF placement, alignment, volatile registers, checked inline assembly, and zero-runtime freestanding builds.',
    highlights: [
      '//sigo:interrupt, //sigo:section, //sigo:align, //go:embed',
      'volatile MMIO & constraint-checked asm.Inline',
      'Optional Cortex-M MPU nilguard & freestanding .FLM loaders',
    ],
  },
  {
    id: 'toolchain',
    icon: 'terminal',
    title: 'Unified CLI & Bundled Toolchain',
    summary:
      'One sigoc binary drives compilation, linking, size analysis, QEMU execution, unit tests, and flashing—backed by bundled Clang, LLD, and prebuilt target sysroots.',
    highlights: [
      'Outputs .elf, .bin, .hex, and .uf2 with embedded metadata',
      'J-Link, probe-rs, OpenOCD, DFU, UF2, ST-Link, HalfKay, QEMU',
      'CMSIS .FLM external QSPI flash loader support',
    ],
  },
  {
    id: 'debug',
    icon: 'bug_report',
    title: 'Goroutine-Aware Debugging',
    summary:
      'Inspect live firmware on hardware or in QEMU with full Go type visibility, per-goroutine stacks, and decoded runtime panics and CPU fault registers.',
    highlights: [
      'sigoc gdb with gdb.py pretty-printers & sigoc dap server',
      'SEGGER Ozone RTOS awareness plugin (rtos.js)',
      'Decoded CFSR/HFSR (Cortex-M), mcause (RISC-V), EXCCAUSE (Xtensa)',
    ],
  },
  {
    id: 'ide',
    icon: 'integration_instructions',
    title: 'JetBrains GoLand & IntelliJ Plugin',
    badge: 'Coming soon',
    summary:
      'First-class IDE integration powered by sigoc JSON interfaces—automatic SDK staging, target/core switching, schema-validated target.yaml, and integrated serial console.',
    highlights: [
      'Auto-stages merged GOROOT via sigoc root',
      'Directive completion, inspections, and multi-core run configs',
      'Auto-reconnecting USB serial console across reflashes',
    ],
  },
  {
    id: 'mcp',
    icon: 'smart_toy',
    title: 'AI Coding Agent Ready (sigoc mcp)',
    summary:
      'Built-in Model Context Protocol server lets Claude Code, Cursor, Codex, and JetBrains AI build, test, flash, read serial logs, and debug hardware safely through structured tools.',
    highlights: [
      'Structured diagnostics, heap stats, and peripheral register reads',
      'Multi-board simultaneous debug sessions & IDE session sharing',
      'Guardrails: --allow-flash and opt-in --allow-writes flags',
    ],
  },
];

export const ARCH_FAMILIES: ArchFamily[] = [
  {
    id: 'arm',
    name: 'ARM Cortex-M',
    tagline: 'From ultra-low-power M0+ to 600 MHz M7 & dual-core M33',
    targets: [
      { label: 'Cortex-M0 / M0+ / M1', detail: 'armv6m' },
      { label: 'Cortex-M3', detail: 'armv7m' },
      { label: 'Cortex-M4 / M7', detail: 'armv7em (softfp / hardfp)' },
      { label: 'Cortex-M23 / M33 / M35P', detail: 'armv8m.base / armv8m.main' },
      { label: 'Cortex-M52 / M55 / M85', detail: 'armv8.1m.main' },
    ],
    notes: 'Supports STM32H7, RP2040/RP2350, nRF52840, SAMD21/SAMD51, i.MX RT1062, and QEMU MPS2.',
  },
  {
    id: 'riscv',
    name: 'RISC-V RV32',
    tagline: 'Compressed 32-bit RISC-V including Hazard3 SMP & mixed AMP',
    targets: [
      { label: 'RV32IMC', detail: 'rv32imc_zicsr_zifencei (ESP32-C3)' },
      { label: 'RV32IMAC', detail: 'rv32imac_zicsr_zifencei' },
      { label: 'RP2350 Hazard3', detail: 'rp2350-hazard3 (bitmanip + Zc*)' },
    ],
    notes: 'Shares the same RP2350 HAL with Cortex-M33—run SMP on two harts or mixed Arm + RISC-V AMP.',
  },
  {
    id: 'xtensa',
    name: 'Xtensa LX6 / LX7',
    tagline: 'Espressif Wi-Fi & BLE silicon with bundled LLVM 23 toolchain',
    targets: [
      { label: 'ESP32 (LX6)', detail: 'esp32 · Dual-core Wi-Fi + BLE' },
      { label: 'ESP32-S2 (LX7)', detail: 'esp32s2 · Native USB OTG + Wi-Fi' },
      { label: 'ESP32-S3 (LX7)', detail: 'esp32s3 · Dual-core Wi-Fi + BLE + USB' },
    ],
    notes: 'Normalized radio archives work directly with unmodified LLD and integrated ROM serial flashing.',
  },
];

export const BOARDS: BoardEntry[] = [
  {
    name: 'Arduino GIGA R1 WiFi',
    vendor: 'Arduino',
    pkg: 'arduino/gigar1wifi',
    mcu: 'STM32H747XI',
    cpus: ['stm32h747xi', 'stm32h747xi-cm7', 'stm32h747xi-cm4'],
    archs: ['arm'],
    features: 'Dual Cortex-M7 + M4, CYW4343W Wi-Fi/BT, DSI Display, SDRAM, QSPI FLM, ATECC608A',
  },
  {
    name: 'Raspberry Pi Pico 2 W',
    vendor: 'Raspberry Pi',
    pkg: 'raspberrypi/pico2w',
    mcu: 'RP2350',
    cpus: ['rp2350', 'rp2350-riscv'],
    archs: ['arm', 'riscv'],
    features: 'Dual Cortex-M33 / Hazard3 RISC-V, CYW43439 Wi-Fi & BLE, UF2, USB CDC',
  },
  {
    name: 'PJRC Teensy 4.1',
    vendor: 'PJRC',
    pkg: 'pjrc/teensy41',
    mcu: 'MIMXRT1062',
    cpus: ['imxrt1062'],
    archs: ['arm'],
    features: '600 MHz Cortex-M7, 8 MB QSPI XIP, HalfKay HID flashing, dual 480 Mbps USB CDC',
  },
  {
    name: 'Espressif ESP32-C3-DevKitM-1',
    vendor: 'Espressif',
    pkg: 'espressif/esp32c3devkitm1',
    mcu: 'ESP32-C3-MINI-1',
    cpus: ['esp32c3'],
    archs: ['riscv'],
    features: '160 MHz RV32IMC RISC-V, 2.4 GHz Wi-Fi & BLE 5.0 coex, WS2812 NeoPixel',
  },
  {
    name: 'Arduino Nano ESP32',
    vendor: 'Arduino',
    pkg: 'arduino/nanoesp32',
    mcu: 'ESP32-S3',
    cpus: ['esp32s3'],
    archs: ['xtensa'],
    features: 'Dual Xtensa LX7, Wi-Fi & BLE, RGB LED, USB Serial/JTAG console',
  },
  {
    name: 'Seeed XIAO nRF52840 Sense',
    vendor: 'Seeed Studio',
    pkg: 'seeed/xiaonrf52840sense',
    mcu: 'nRF52840',
    cpus: ['nrf52840'],
    archs: ['arm'],
    features: 'Cortex-M4F, BLE 5.4 / Thread / Zigbee / NFC, 6-axis IMU, PDM mic, QSPI flash',
  },
  {
    name: 'Pimoroni Plasma 2350 W',
    vendor: 'Pimoroni',
    pkg: 'pimoroni/plasma2350w',
    mcu: 'RP2350',
    cpus: ['rp2350', 'rp2350-riscv'],
    archs: ['arm', 'riscv'],
    features: 'Dual Cortex-M33 / Hazard3, RM2 Wi-Fi & BLE, LED strip terminals, Qw/ST I2C',
  },
  {
    name: 'Inland ESP32-WROOM USB-C',
    vendor: 'Inland',
    pkg: 'inland/esp32wroom',
    mcu: 'ESP32-WROOM-32E',
    cpus: ['esp32'],
    archs: ['xtensa'],
    features: 'Dual Xtensa LX6, 4 MB flash, Wi-Fi & BLE coex, dual 8-bit DAC',
  },
  {
    name: 'Wemos S2 Mini',
    vendor: 'Wemos',
    pkg: 'wemos/s2mini',
    mcu: 'ESP32-S2',
    cpus: ['esp32s2'],
    archs: ['xtensa'],
    features: 'Xtensa LX7, 4 MB flash + optional 2 MB PSRAM, Wi-Fi, native USB OTG CDC',
  },
  {
    name: 'Adafruit Feather M4 CAN',
    vendor: 'Adafruit',
    pkg: 'adafruit/featherm4can',
    mcu: 'ATSAME51J19A',
    cpus: ['atsame51j19a'],
    archs: ['arm'],
    features: 'Cortex-M4F, integrated CAN transceiver, NeoPixel, UART / SPI / I2C',
  },
  {
    name: 'FANKE FK750M1-VBT6',
    vendor: 'FANKE',
    pkg: 'fanke/fk750m1',
    mcu: 'STM32H750VBT6',
    cpus: ['stm32h750vb'],
    archs: ['arm'],
    features: 'Cortex-M7, 8 MB QSPI XIP (qspi_boot + CMSIS loader), ST7789V display pins, microSD',
  },
  {
    name: 'Waveshare RP2040-LCD-0.96',
    vendor: 'Waveshare',
    pkg: 'waveshare/rp2040lcd096',
    mcu: 'RP2040',
    cpus: ['rp2040'],
    archs: ['arm'],
    features: 'Dual Cortex-M0+, 160x80 ST7735S IPS LCD, 2 MB QSPI flash, LiPo charger',
  },
];

export const WORKFLOW_TABS: WorkflowTab[] = [
  {
    id: 'quickstart',
    label: '1. Verify & Run in QEMU',
    subtitle: 'Check your environment and boot a bare-metal Go program with zero hardware.',
    command: `sigoc doctor
sigoc build --size -o firmware.elf .
sigoc flash .`,
    output: `$ sigoc doctor
  sigoc      v0.1.0 (GoIR / LLVM 23)
  host go    go1.26.0
  toolchain  clang, ld.lld, llvm-objcopy (bundled)
  sysroots   armv6m, armv7m, armv7em, armv8m, rv32imc, rv32imac, esp32, esp32s2, esp32s3

$ sigoc flash .
  building   mps2an500 (armv7em, hardfp)
  flash      42.8 KB / 4.0 MB   ram  18.4 KB / 1.0 MB
  qemu       mps2-an500 (semihosting)
Hello from a bare-metal SiGo goroutine!`,
  },
  {
    id: 'test',
    label: '2. Target Unit Tests',
    subtitle: 'Compile standard *_test.go files and execute them on Cortex-M7 or physical boards.',
    command: `sigoc test -v --run TestChannel ./...`,
    output: `$ sigoc test -v --run TestChannel ./...
=== RUN   TestChannelRoundTrip
--- PASS: TestChannelRoundTrip (0.00s)
PASS
ok      example.com/hello-sigo   0.18s (qemu: mps2an500)`,
  },
  {
    id: 'flash',
    label: '3. Flash & Inspect Size',
    subtitle: 'Automatic target detection via .sigo.target ELF metadata and multi-backend flashing.',
    command: `sigoc size --sections ./bin/firmware.elf
sigoc flash ./bin/firmware.elf -p probe-rs`,
    output: `$ sigoc size --sections ./bin/firmware.elf
  target     stm32h747xi (Cortex-M7, hardfp)
  .text      68.4 KB
  .rodata    14.2 KB
  .data       1.1 KB
  .bss       24.6 KB
  FLASH      83.7 KB / 1.0 MB  (8.2%)
  RAM        25.7 KB / 512 KB  (5.0%)

$ sigoc flash ./bin/firmware.elf -p probe-rs
  flashing   STM32H747XIHx via probe-rs (SWD 4000 kHz) ... done`,
  },
  {
    id: 'mcp',
    label: '4. Debug & AI Agents (MCP)',
    subtitle: 'Launch goroutine-aware GDB or connect Claude Code, Cursor, and Codex via sigoc mcp.',
    command: `claude mcp add sigo -- sigoc mcp
sigoc gdb ./bin/firmware.elf`,
    output: `$ claude mcp add sigo -- sigoc mcp
Added stdio MCP server "sigo" (sigoc mcp)

  tools      build, size, flash, test, debug_start, debug_breakpoints,
             debug_goroutines, peripherals_read, debug_fault, serial_monitor
  safety     --allow-flash=true  --allow-writes=false (opt-in RAM/register writes)`,
  },
];

export const REPOSITORIES: RepoCard[] = [
  {
    name: 'sigo',
    modulePath: 'github.com/waj334/sigo',
    url: 'https://github.com/waj334/sigo',
    tag: 'Compiler & Runtime',
    description:
      'The sigoc CLI, Go SSA frontend, GoIR MLIR dialect, bare-metal runtime, standard library, GDB/DAP debugger, and MCP server.',
  },
  {
    name: 'chip',
    modulePath: 'pkg.si-go.dev/chip',
    url: 'https://github.com/waj334/chip',
    tag: 'MCU HAL & Startup',
    description:
      'Chip definitions, startup code, linker templates, and standardized generic HAL interfaces for ARM Cortex-M, RISC-V, and Xtensa.',
  },
  {
    name: 'board',
    modulePath: 'pkg.si-go.dev/board',
    url: 'https://github.com/waj334/board',
    tag: '26+ Board Packages',
    description:
      'Board support packages mapping silkscreen pins, LEDs, buttons, UART/SPI/I2C buses, displays, and integrated Wi-Fi/BLE radios.',
  },
  {
    name: 'drivers',
    modulePath: 'pkg.si-go.dev/drivers',
    url: 'https://github.com/waj334/drivers',
    tag: 'Generic Drivers',
    description:
      'Zero-interface-dispatch peripheral drivers built on Go generics for Wi-Fi/BLE radios, displays, sensors, secure elements, and flash.',
  },
];

export const DOC_LINKS = [
  {
    title: 'Getting Started',
    href: 'https://github.com/waj334/sigo/blob/development/docs/quickstart.md',
  },
  {
    title: 'Device Programming',
    href: 'https://github.com/waj334/sigo/blob/development/docs/flashing.md',
  },
  {
    title: 'Language & Directives',
    href: 'https://github.com/waj334/sigo/blob/development/docs/language-and-directives.md',
  },
  {
    title: 'Debugging Guide',
    href: 'https://github.com/waj334/sigo/blob/development/docs/debugging.md',
  },
  {
    title: 'AI Coding Agents (MCP)',
    href: 'https://github.com/waj334/sigo/blob/development/docs/ai-agents.md',
  },
];
