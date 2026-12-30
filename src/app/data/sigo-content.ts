import type { ArchFilter, ArchId } from './boards-parser';

export {
  BOARDS_README_URL,
  BOARDS_REPO_URL,
  parseBoardsReadme,
  type ArchFilter,
  type ArchId,
  type BoardEntry,
} from './boards-parser';
export { GENERATED_BOARDS } from './boards.generated';
export {
  HOST_PLATFORMS,
  SIGO_RELEASES_API_URL,
  SIGO_RELEASES_PAGE_URL,
  SIGO_RELEASE_WORKFLOW_URL,
  detectHostPlatform,
  formatBytes,
  parseGitHubReleases,
  parseGoVersionFromWorkflow,
  type HostPlatformId,
  type HostPlatformInfo,
  type ReleaseAssetInfo,
  type ReleaseChannelInfo,
  type ReleasesCatalog,
} from './releases-parser';
export { GENERATED_RELEASES } from './releases.generated';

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

export interface FeatureCardAction {
  label: string;
  url: string;
  icon: string;
}

export interface FeatureCard {
  id: string;
  icon: string;
  title: string;
  badge?: string;
  action?: FeatureCardAction;
  summary: string;
  highlights: string[];
}

export interface ArchFamily {
  id: ArchId;
  name: string;
  tagline: string;
  targets: { label: string; detail: string }[];
  notes: string;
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
    title: 'Go Source',
    subtitle: 'Idiomatic Go',
    detail: 'Goroutines, channels, generics, closures, range-over-func, and CGo.',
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
    title: 'Optimizer Pipeline',
    subtitle: 'GoIR (MLIR) Passes',
    detail: 'Transforms GoIR through escape analysis, static literal promotion, global DCE, and runtime lowering.',
  },
  {
    step: '04',
    icon: 'developer_board',
    title: 'LLVM + LLD',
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

export const GOIR_COMPARISON = {
  goFile: 'sample.go',
  goCode: `func nextSample(ch chan int, gain int) int {
\tselect {
\tcase v := <-ch:
\t\treturn clamp(v*gain + 1)
\tdefault:
\t\treturn fallback()
\t}
}`,
  goirCode: `go.func @main.nextSample(%ch: !go.chan<!go.si>, %gain: !go.si) -> !go.si {
  go.chan.select %ch[^recv] ^default, ^exit
    {hasDefault, send = array<i1: false>} : (!go.chan<!go.si>) -> ()
^recv:
  %v = go.chan.recv %ch : (!go.chan<!go.si>) -> !go.si
  %0 = muli %v, %gain : (!go.si, !go.si) -> !go.si
  %1 = constant (1 : i64) : !go.si
  %2 = addi %0, %1 : (!go.si, !go.si) -> !go.si
  %3 = call @main.clamp(%2) : (!go.si) -> !go.si
  return %3 : !go.si
^default:
  %4 = call @main.fallback() : () -> !go.si
  return %4 : !go.si
}`,
};

export const CODE_EXAMPLES: CodeExample[] = [
  {
    id: 'qemu',
    label: 'Goroutines',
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
    label: 'Board HAL',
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
    id: 'asm',
    label: 'Inline ASM',
    badge: 'Checked Constraints',
    filename: 'dsp.go',
    targetFile: 'target.yaml',
    description:
      'Named {{operand}} templates, Out/In/InOut constraints, early-clobber Reserve, explicit clobbers, and typed GPR/FPU register classes.',
    command: 'sigoc build -Oz -o firmware.elf .',
    code: `package main

import (
\t"asm"
\t"asm/register"
\t"fmt"

\t_ "pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7"
)

// Named outputs, early-clobber Reserve, and CC clobber.
func addSub(x, y int32) (sum, diff int32) {
\tasm.Inline(\`
\t\tadds {{sum}}, {{x}}, {{y}}
\t\tsubs {{diff}}, {{x}}, {{y}}\`,
\t\tasm.Out(register.R, &sum, asm.Reserve),
\t\tasm.Out(register.R, &diff),
\t\tasm.In(register.R, x),
\t\tasm.In(register.R, y),
\t\tasm.Clobber(register.CC),
\t)
\treturn
}

// Tied InOut operand on FPU registers (register.T) + Alias.
func fmaSqrt(a, b, acc float32) float32 {
\tasm.Inline(\`
\t\tvfma.f32 {{acc}}, {{a}}, {{b}}
\t\tvsqrt.f32 {{acc}}, {{acc}}\`,
\t\tasm.InOut(register.T, asm.Alias("acc"), &acc),
\t\tasm.In(register.T, a),
\t\tasm.In(register.T, b),
\t)
\treturn acc
}

func main() {
\tsum, diff := addSub(10, 3)
\tmag := fmaSqrt(float32(sum), float32(diff), 1.0)
\tfmt.Printf("sum=%d diff=%d mag=%.2f\\n", sum, diff, mag)
}`,
    targetYaml: `cpu: stm32h747xi
float: hardfp
opt: z`,
  },
  {
    id: 'lowlevel',
    label: 'ISR & MMIO',
    badge: 'Bare-Metal Control',
    filename: 'irq.go',
    targetFile: 'target.yaml',
    description:
      'Direct hardware control with linker sections, aligned DMA data, interrupt handlers, volatile MMIO, and memory barriers.',
    command: 'sigoc build --size -o firmware.elf .',
    code: `package main

import (
\t"asm"
\t"asm/register"
\t"event"
\t"fmt"

\t"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7"
\t"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/reg/rcc"
\ttim "pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/reg/tim2_3_4_5"
\t_ "pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7"
)

var tick event.Event

//sigo:section .qspi_flash
//sigo:align 32
var lut = [256]uint32{0x01, 0x02, 0x04}

//sigo:interrupt Tim2Handler
func tim2ISR() {
\ttim.Tim2.Sr.ClearUif()
\tasm.Inline("dsb sy", asm.Clobber(register.Memory))
\ttick.Signal()
}

//sigo:stacksize 8192
func sampleWorker() {
\tfor {
\t\ttick.Wait()
\t\tsample := lut[tim.Tim2.Cnt.Load()&0xFF]
\t\tfmt.Printf("sample=0x%02x\\n", sample)
\t}
}

func main() {
\t// Launches sampleWorker with its requested 8 KB stack.
\tgo sampleWorker()

\t// Enable TIM2 clock, configure 1 kHz update tick, and start the timer.
\trcc.Rcc.Apb1lenr.SetTim2en(true)
\ttim.Tim2.Psc.SetPsc(63)   // 64 MHz HSI -> 1 MHz tick
\ttim.Tim2.Arr.Store(999)   // 1 kHz update interrupt
\ttim.Tim2.Egr.SetUg()      // latch PSC and ARR
\ttim.Tim2.Sr.ClearUif()
\ttim.Tim2.Dier.SetUie(true)
\tstm32h7.IrqTim2.Enable()
\ttim.Tim2.Cr1.SetCen(true)

\tselect {}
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
    label: 'Tests',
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
      'Multi-core SMP & heterogeneous AMP scheduling',
      'ISR-safe atomic, critical section, and event.Signal primitives',
    ],
  },
  {
    id: 'hardware',
    icon: 'memory',
    title: 'Hardware-First Language Extensions',
    summary:
      'Drop down to the metal without leaving Go. Control ELF placement, alignment, volatile registers, and checked inline assembly.',
    highlights: [
      '//sigo:interrupt, //sigo:section, //sigo:align, //go:embed',
      'volatile MMIO & constraint-checked asm.Inline',
      'Zero-cost generic HAL drivers with no interface dispatch',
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
      'sigoc gdb with Go type pretty-printers & sigoc dap server',
      'Goroutines shown as threads with per-goroutine stepping',
      'Decoded CFSR/HFSR (Cortex-M), mcause (RISC-V), EXCCAUSE (Xtensa)',
    ],
  },
  {
    id: 'ide',
    icon: 'integration_instructions',
    title: 'JetBrains GoLand & IntelliJ Plugin',
    action: {
      label: 'Install from Marketplace',
      url: 'https://plugins.jetbrains.com/plugin/37806-sigo',
      icon: 'download',
    },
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
    tagline: 'Espressif Wi-Fi & BLE silicon with bundled LLVM toolchain',
    targets: [
      { label: 'ESP32 (LX6)', detail: 'esp32 · Dual-core Wi-Fi + BLE' },
      { label: 'ESP32-S2 (LX7)', detail: 'esp32s2 · Native USB OTG + Wi-Fi' },
      { label: 'ESP32-S3 (LX7)', detail: 'esp32s3 · Dual-core Wi-Fi + BLE + USB' },
    ],
    notes: 'Normalized radio archives work directly with unmodified LLD and integrated ROM serial flashing.',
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
  sigoc      v0.1.0 (GoIR / LLVM)
  host go    ok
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
    title: 'Overview',
    slug: 'index',
  },
  {
    title: 'Getting Started',
    slug: 'quickstart',
  },
  {
    title: 'Device Programming',
    slug: 'flashing',
  },
  {
    title: 'Language & Directives',
    slug: 'language-and-directives',
  },
  {
    title: 'Debugging Guide',
    slug: 'debugging',
  },
  {
    title: 'AI Coding Agents (MCP)',
    slug: 'ai-agents',
  },
];
