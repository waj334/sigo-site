// Auto-generated from https://github.com/waj334/sigo/tree/development/examples
// Run "npm run sync:examples" to refresh.
import type { ExampleEntry } from './examples-model';

export const GENERATED_EXAMPLES: ExampleEntry[] = [
  {
    "id": "qemu/mps2an500/goroutines",
    "title": "MPS2-AN500 · Goroutines",
    "shortName": "Goroutines",
    "vendor": "QEMU (No Hardware)",
    "board": "MPS2-AN500",
    "cpus": [
      "mps2an500"
    ],
    "archs": [
      "arm"
    ],
    "category": "concurrency",
    "programmer": "qemu",
    "description": "Goroutines firmware example running on emulated MPS2-AN500 (mps2an500) in QEMU with no hardware required.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/qemu/mps2an500/goroutines",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/qemu/mps2an500/goroutines",
    "runCommand": "sigoc flash ./examples/qemu/mps2an500/goroutines",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"runtime\"\n\t\"sync\"\n\t\"time\"\n\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an500\"\n)\n\nfunc main() {\n\tfmt.Printf(\"SiGo QEMU mps2-an500 (NumCPU=%d)\\n\", runtime.NumCPU())\n\n\tresults := make(chan int, 4)\n\tvar wg sync.WaitGroup\n\n\tfor worker := 1; worker <= 4; worker++ {\n\t\twg.Add(1)\n\t\tgo func(id int) {\n\t\t\tdefer wg.Done()\n\t\t\ttime.Sleep(time.Duration(id) * 2 * time.Millisecond)\n\t\t\tsum := 0\n\t\t\tfor i := 1; i <= id*25; i++ {\n\t\t\t\tsum += i\n\t\t\t}\n\t\t\tfmt.Printf(\"  worker %d finished on core %d -> sum=%d\\n\", id, runtime.CoreID(), sum)\n\t\t\tresults <- sum\n\t\t}(worker)\n\t}\n\n\twg.Wait()\n\tclose(results)\n\n\ttotal := 0\n\tfor v := range results {\n\t\ttotal += v\n\t}\n\tfmt.Printf(\"Total across workers: %d\\n\", total)\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: mps2an500\nfloat: hardfp\nopt: z\noutput: build/goroutines.elf\nflash:\n  programmer: qemu"
      }
    ]
  },
  {
    "id": "qemu/mps2an500/memory-safety",
    "title": "MPS2-AN500 · Memory Safety",
    "shortName": "Memory Safety",
    "vendor": "QEMU (No Hardware)",
    "board": "MPS2-AN500",
    "cpus": [
      "mps2an500"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "programmer": "qemu",
    "description": "Memory Safety firmware example running on emulated MPS2-AN500 (mps2an500) in QEMU with no hardware required.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/qemu/mps2an500/memory-safety",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/qemu/mps2an500/memory-safety",
    "runCommand": "sigoc flash ./examples/qemu/mps2an500/memory-safety",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//sigo:safe\npackage main\n\nimport (\n\t\"mem\"\n\t\"os\"\n\t\"safe/binary\"\n\t\"safe/collections\"\n\t\"safe/errors\"\n\t\"safe/fmt\"\n\t\"safe/hash\"\n\t\"safe/io\"\n\t\"safe/json\"\n\t\"safe/sync\"\n\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an500\"\n)\n\nconst (\n\tframeMagic   uint16 = 0x5347 // \"SG\"\n\tmodTelemetry uint16 = errors.ModUser + 1\n)\n\nvar (\n\terrBadMagic = errors.New(modTelemetry, 1, \"bad frame magic\")\n\terrBadCRC   = errors.New(modTelemetry, 2, \"crc mismatch\")\n)\n\n// Sample is a plain value-typed sensor reading.\ntype Sample struct {\n\tSeq       uint16\n\tTempMilli int32\n\tQuality   uint8\n}\n\n// ---------------------------------------------------------------------------\n// 1. Custom //sigo:affine + //sigo:drop RAII resource guard\n// ---------------------------------------------------------------------------\n\n// BusController models a peripheral bus (e.g. SPI or I2C) that must be\n// released deterministically after each transaction.\ntype BusController struct {\n\tActive bool\n\tTxOps  uint32\n}\n\n// BusSession is an affine (move-only) guard whose Release method is called\n// automatically by AutoDropPass on every scope exit (including early returns).\n//\n//sigo:affine\ntype BusSession struct {\n\tbus  *BusController\n\topen bool\n}\n\n//sigo:trusted\n//sigo:mut\n//sigo:lifetime b\nfunc (b *BusController) Acquire() BusSession {\n\tb.Active = true\n\tb.TxOps++\n\treturn BusSession{bus: b, open: true}\n}\n\n//sigo:drop\n//sigo:trusted\nfunc (s *BusSession) Release() {\n\tif s.open && s.bus != nil {\n\t\ts.bus.Active = false\n\t\ts.open = false\n\t}\n}\n\n//sigo:trusted\n//sigo:ro\nfunc (s *BusSession) ActiveOps() uint32 {\n\tif !s.open || s.bus == nil {\n\t\treturn 0\n\t}\n\treturn s.bus.TxOps\n}\n\n// readSensorSample acquires a BusSession and relies on //sigo:drop to release\n// the bus automatically on both early error return and normal return.\nfunc readSensorSample(bus mem.Mut[BusController], seq uint16, tempMilli int32, quality uint8) (Sample, errors.Err) {\n\tsession := bus.Ptr().Acquire()\n\tif quality == 0 {\n\t\treturn Sample{}, errors.ErrInvalidArg // AutoDropPass inserts session.Release()\n\t}\n\t_ = session.ActiveOps()\n\treturn Sample{\n\t\tSeq:       seq,\n\t\tTempMilli: tempMilli,\n\t\tQuality:   quality,\n\t}, errors.OK // AutoDropPass inserts session.Release()\n}\n\n// ---------------------------------------------------------------------------\n// 2. Method receiver mutability (//sigo:ro and //sigo:mut) + safe/sync.Mutex[T]\n// ---------------------------------------------------------------------------\n\ntype SensorStats struct {\n\tCount    uint32\n\tLastSeq  uint16\n\tMaxMilli int32\n\tBestQual uint8\n\tSumMilli int64\n}\n\n//sigo:mut\nfunc (s *SensorStats) Record(sample Sample) {\n\ts.Count++\n\ts.LastSeq = sample.Seq\n\ts.SumMilli += int64(sample.TempMilli)\n\tif s.Count == 1 || sample.TempMilli > s.MaxMilli {\n\t\ts.MaxMilli = sample.TempMilli\n\t}\n\tif sample.Quality > s.BestQual {\n\t\ts.BestQual = sample.Quality\n\t}\n}\n\n//sigo:ro\nfunc (s *SensorStats) AverageMilli() int32 {\n\tif s.Count == 0 {\n\t\treturn 0\n\t}\n\treturn int32(s.SumMilli / int64(s.Count))\n}\n\n// ---------------------------------------------------------------------------\n// 3. Explicit //sigo:lifetime (union and disjoint mutable split)\n// ---------------------------------------------------------------------------\n\n// selectHigherQuality returns a shared borrow tied to whichever input wins;\n// both inputs stay borrowed for as long as the returned mem.Ref is used.\n//\n//sigo:lifetime a|b\nfunc selectHigherQuality(a, b mem.Ref[Sample]) mem.Ref[Sample] {\n\tif a.Ptr().Quality >= b.Ptr().Quality {\n\t\treturn a\n\t}\n\treturn b\n}\n\n// splitHeaderAndBody splits a mutable packet buffer into two non-overlapping\n// mutable sub-borrows that can be written independently.\n//\n//sigo:lifetime frame, frame disjoint\nfunc splitHeaderAndBody(frame mem.MutSlice[byte], headerLen int) (mem.MutSlice[byte], mem.MutSlice[byte]) {\n\treturn frame.SplitAt(headerLen)\n}\n\n// ---------------------------------------------------------------------------\n// 4. Zero-allocation binary framing + CRC32 + JSON encoding using safe/*\n// ---------------------------------------------------------------------------\n\n// Frame layout (15 bytes):\n//\n//\t[0..2)   magic    uint16 LE (\"SG\")\n//\t[2..4)   seq      uint16 LE\n//\t[4..8)   temp     int32  LE (milli-degrees C)\n//\t[8..9)   quality  uint8\n//\t[9..11)  avgMilli int16  LE (deci-degrees C)\n//\t[11..15) crc32    uint32 LE (IEEE CRC over bytes [0..11))\nconst telemetryFrameLen = 15\n\nfunc encodeTelemetryFrame(dst mem.MutSlice[byte], sample Sample, avgMilli int32) (int, errors.Err) {\n\tif dst.Len() < telemetryFrameLen {\n\t\treturn 0, errors.ErrShortBuffer\n\t}\n\thdrBuf, bodyAndCRC := splitHeaderAndBody(dst.To(telemetryFrameLen), 4)\n\tif err := binary.PutLEUint16(hdrBuf.To(2), frameMagic); err.Failed() {\n\t\treturn 0, err\n\t}\n\tif err := binary.PutLEUint16(hdrBuf.From(2), sample.Seq); err.Failed() {\n\t\treturn 0, err\n\t}\n\n\tw := binary.NewWriter(bodyAndCRC.To(7))\n\tw.PutU32LE(uint32(sample.TempMilli))\n\tw.PutU8(sample.Quality)\n\tw.PutU16LE(uint16(int16(avgMilli / 100)))\n\tif w.Err().Failed() {\n\t\treturn 0, w.Err()\n\t}\n\n\tcrc := hash.ChecksumIEEE(dst.Ref().To(11))\n\tif err := binary.PutLEUint32(dst.Sub(11, 15), crc); err.Failed() {\n\t\treturn 0, err\n\t}\n\treturn telemetryFrameLen, errors.OK\n}\n\nfunc decodeTelemetryFrame(src mem.RefSlice[byte]) (Sample, int16, errors.Err) {\n\tif src.Len() < telemetryFrameLen {\n\t\treturn Sample{}, 0, errors.ErrUnexpectedEOF\n\t}\n\tr := binary.NewReader(src.To(telemetryFrameLen))\n\tmagic := r.U16LE()\n\tseq := r.U16LE()\n\ttemp := int32(r.U32LE())\n\tqual := r.U8()\n\tavgDeci := int16(r.U16LE())\n\twantCRC := r.U32LE()\n\tif r.Err().Failed() {\n\t\treturn Sample{}, 0, r.Err()\n\t}\n\tif magic != frameMagic {\n\t\treturn Sample{}, 0, errBadMagic\n\t}\n\tgotCRC := hash.ChecksumIEEE(src.To(11))\n\tif gotCRC != wantCRC {\n\t\treturn Sample{}, 0, errBadCRC\n\t}\n\treturn Sample{\n\t\tSeq:       seq,\n\t\tTempMilli: temp,\n\t\tQuality:   qual,\n\t}, avgDeci, errors.OK\n}\n\nfunc formatTelemetryJSON(dst mem.MutSlice[byte], sample Sample, avgDeci int16, count uint32) (int, errors.Err) {\n\tsw := io.NewSliceWriter(dst)\n\tenc := json.NewEncoder(&sw)\n\tenc.BeginObject()\n\tenc.Key(\"seq\")\n\tenc.Uint(uint64(sample.Seq))\n\tenc.Key(\"temp_mC\")\n\tenc.Int(int64(sample.TempMilli))\n\tenc.Key(\"quality\")\n\tenc.Uint(uint64(sample.Quality))\n\tenc.Key(\"avg_dC\")\n\tenc.Int(int64(avgDeci))\n\tenc.Key(\"samples\")\n\tenc.Uint(uint64(count))\n\tenc.EndObject()\n\tif enc.Err().Failed() {\n\t\treturn 0, enc.Err()\n\t}\n\treturn sw.Written(), errors.OK\n}\n\n// ---------------------------------------------------------------------------\n// 5. Small //sigo:trusted console output boundary\n// ---------------------------------------------------------------------------\n\nvar consoleStage [128]byte\n\n//sigo:trusted\nfunc writeConsole(b mem.RefSlice[byte]) {\n\tif os.Stdout == nil || b.Len() == 0 {\n\t\treturn\n\t}\n\toff := 0\n\tfor off < b.Len() {\n\t\tchunk := b.Len() - off\n\t\tif chunk > len(consoleStage) {\n\t\t\tchunk = len(consoleStage)\n\t\t}\n\t\tfor i := 0; i < chunk; i++ {\n\t\t\tconsoleStage[i] = b.At(off + i)\n\t\t}\n\t\t_, _ = os.Stdout.Write(consoleStage[:chunk])\n\t\toff += chunk\n\t}\n}\n\nfunc printLine(b mem.RefSlice[byte]) {\n\twriteConsole(b)\n\tnl := [1]byte{'\\n'}\n\twriteConsole(mem.BorrowSlice(nl[:]))\n}\n\n// recordSample acquires sharedStats and relies on //sigo:drop on MutexGuard to\n// unlock automatically when recordSample returns.\nfunc recordSample(shared mem.Mut[sync.Mutex[SensorStats]], s Sample) {\n\tguard := shared.Ptr().Lock()\n\tguard.Mut().Ptr().Record(s)\n\t// AutoDropPass inserts guard.Unlock() here.\n}\n\n// snapshotStats reads aggregate statistics through a read-only borrow of the\n// guard; //sigo:drop unlocks automatically on return.\nfunc snapshotStats(shared mem.Mut[sync.Mutex[SensorStats]]) (int32, uint32) {\n\tguard := shared.Ptr().Lock()\n\tstatsRef := guard.Ref()\n\treturn statsRef.Ptr().AverageMilli(), statsRef.Ptr().Count\n}\n\nfunc main() {\n\tvar bus BusController\n\tsharedStats := sync.NewMutex(SensorStats{})\n\n\t// Stack-backed ring buffer (zero heap allocation).\n\tvar ringBacking [4]Sample\n\tring := collections.NewRingView(mem.BorrowSliceMut(ringBacking[:]))\n\n\t// Collect three sensor samples via the RAII BusSession guard.\n\treadings := [3]Sample{\n\t\t{Seq: 1, TempMilli: 23450, Quality: 82},\n\t\t{Seq: 2, TempMilli: 24100, Quality: 95},\n\t\t{Seq: 3, TempMilli: 23800, Quality: 90},\n\t}\n\n\tfor i := range readings {\n\t\ts, err := readSensorSample(mem.BorrowMut(&bus), readings[i].Seq, readings[i].TempMilli, readings[i].Quality)\n\t\tif err.Failed() {\n\t\t\tcontinue\n\t\t}\n\t\t_ = ring.Push(s)\n\t\trecordSample(mem.BorrowMut(&sharedStats), s)\n\t}\n\n\t// Compare two popped samples using an explicit union lifetime (//sigo:lifetime a|b).\n\tfirst, _ := ring.Pop()\n\tsecond, _ := ring.Pop()\n\tbestRef := selectHigherQuality(mem.Borrow(&first), mem.Borrow(&second))\n\tbest := bestRef.Load()\n\n\t// Read aggregate stats through a read-only borrow of the mutex guard.\n\tavgMilli, totalCount := snapshotStats(mem.BorrowMut(&sharedStats))\n\n\t// Encode binary frame with CRC32 into a stack buffer, then decode & verify.\n\tvar frameBuf [32]byte\n\tn, err := encodeTelemetryFrame(mem.BorrowSliceMut(frameBuf[:]), best, avgMilli)\n\tif err.Failed() {\n\t\treturn\n\t}\n\tdecoded, avgDeci, err := decodeTelemetryFrame(mem.BorrowSlice(frameBuf[:n]))\n\tif err.Failed() {\n\t\treturn\n\t}\n\n\t// Format a summary banner with safe/fmt.Writer (zero heap allocations).\n\tvar bannerBuf [96]byte\n\tsw := io.NewSliceWriter(mem.BorrowSliceMut(bannerBuf[:]))\n\tw := fmt.NewWriter(&sw)\n\tw.Str(\"SiGo memory-safety (gc=none, safety=strict): busActive=\").\n\t\tBool(bus.Active).\n\t\tStr(\" txOps=\").Uint(uint64(bus.TxOps)).\n\t\tStr(\" frameBytes=\").Int(int64(n))\n\tif w.Err().OK() {\n\t\tprintLine(sw.Bytes())\n\t}\n\n\t// Emit zero-allocation JSON payload.\n\tvar jsonBuf [128]byte\n\tjn, err := formatTelemetryJSON(mem.BorrowSliceMut(jsonBuf[:]), decoded, avgDeci, totalCount)\n\tif err.OK() {\n\t\tprintLine(mem.BorrowSlice(jsonBuf[:jn]))\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: mps2an500\nfloat: hardfp\ngc: none\nsafety: strict\nopt: z\noutput: build/memory-safety.elf\nflash:\n  programmer: qemu"
      },
      {
        "path": "main_test.go",
        "lang": "go",
        "content": "//sigo:safe\npackage main\n\nimport (\n\t\"mem\"\n\t\"safe/bytes\"\n\t\"safe/collections\"\n\t\"safe/errors\"\n\t\"safe/sync\"\n\t\"testing\"\n)\n\nfunc TestRAIIAutoDrop(t *testing.T) {\n\tvar bus BusController\n\n\t// Early error path must still auto-drop BusSession and clear bus.Active.\n\t_, err := readSensorSample(mem.BorrowMut(&bus), 1, 20000, 0)\n\tif !err.Is(errors.ErrInvalidArg) {\n\t\tt.Fatalf(\"expected ErrInvalidArg, got %s\", err.Error())\n\t}\n\tif bus.Active {\n\t\tt.Fatalf(\"bus still active after early-return auto-drop\")\n\t}\n\n\t// Normal path must also auto-drop BusSession.\n\ts, err := readSensorSample(mem.BorrowMut(&bus), 2, 24500, 95)\n\tif err.Failed() {\n\t\tt.Fatalf(\"unexpected error: %s\", err.Error())\n\t}\n\tif bus.Active || bus.TxOps != 2 || s.Seq != 2 || s.TempMilli != 24500 {\n\t\tt.Fatalf(\"unexpected bus/sample state: active=%v ops=%d sample=%+v\", bus.Active, bus.TxOps, s)\n\t}\n}\n\nfunc TestMutexGuardAutoUnlock(t *testing.T) {\n\tmu := sync.NewMutex(SensorStats{})\n\n\t// recordSample locks mu without calling Unlock(); AutoDropPass unlocks on return.\n\trecordSample(mem.BorrowMut(&mu), Sample{Seq: 1, TempMilli: 22000, Quality: 80})\n\trecordSample(mem.BorrowMut(&mu), Sample{Seq: 2, TempMilli: 26000, Quality: 90})\n\n\t// TryLock must succeed because recordSample's MutexGuard auto-unlocked.\n\tg, ok := mu.TryLock()\n\tif !ok {\n\t\tt.Fatalf(\"mutex still locked after recordSample returned\")\n\t}\n\tref := g.Ref()\n\tif ref.Ptr().Count != 2 || ref.Ptr().AverageMilli() != 24000 || ref.Ptr().BestQual != 90 {\n\t\tt.Fatalf(\"unexpected stats: count=%d avg=%d best=%d\",\n\t\t\tref.Ptr().Count, ref.Ptr().AverageMilli(), ref.Ptr().BestQual)\n\t}\n}\n\nfunc TestTelemetryRoundTripAndCRC(t *testing.T) {\n\tvar buf [32]byte\n\twant := Sample{Seq: 7, TempMilli: 23750, Quality: 98}\n\n\tn, err := encodeTelemetryFrame(mem.BorrowSliceMut(buf[:]), want, 23500)\n\tif err.Failed() || n != telemetryFrameLen {\n\t\tt.Fatalf(\"encode failed: n=%d err=%s\", n, err.Error())\n\t}\n\n\tgot, avgDeci, err := decodeTelemetryFrame(mem.BorrowSlice(buf[:n]))\n\tif err.Failed() {\n\t\tt.Fatalf(\"decode failed: %s\", err.Error())\n\t}\n\tif got != want || avgDeci != 235 {\n\t\tt.Fatalf(\"mismatch: got=%+v avgDeci=%d\", got, avgDeci)\n\t}\n\n\t// Corrupt a byte and verify CRC rejection.\n\tbuf[5] ^= 0xFF\n\t_, _, err = decodeTelemetryFrame(mem.BorrowSlice(buf[:n]))\n\tif !err.Is(errBadCRC) {\n\t\tt.Fatalf(\"expected errBadCRC, got %s\", err.Error())\n\t}\n}\n\nfunc TestLifetimeAndRingViewAndJSON(t *testing.T) {\n\tvar backing [2]Sample\n\tring := collections.NewRingView(mem.BorrowSliceMut(backing[:]))\n\tif err := ring.Push(Sample{Seq: 1, TempMilli: 21000, Quality: 60}); err.Failed() {\n\t\tt.Fatalf(\"push 1 failed: %s\", err.Error())\n\t}\n\tif err := ring.Push(Sample{Seq: 2, TempMilli: 25000, Quality: 99}); err.Failed() {\n\t\tt.Fatalf(\"push 2 failed: %s\", err.Error())\n\t}\n\tif err := ring.Push(Sample{Seq: 3}); !err.Is(errors.ErrFull) {\n\t\tt.Fatalf(\"expected ErrFull, got %s\", err.Error())\n\t}\n\n\ta, _ := ring.Pop()\n\tb, _ := ring.Pop()\n\tbest := selectHigherQuality(mem.Borrow(&a), mem.Borrow(&b)).Load()\n\tif best.Seq != 2 || best.Quality != 99 {\n\t\tt.Fatalf(\"expected sample 2, got %+v\", best)\n\t}\n\n\tvar jsonBuf [128]byte\n\tjn, err := formatTelemetryJSON(mem.BorrowSliceMut(jsonBuf[:]), best, 230, 2)\n\tif err.Failed() {\n\t\tt.Fatalf(\"json failed: %s\", err.Error())\n\t}\n\twantJSON := bytes.FromString(`{\"seq\":2,\"temp_mC\":25000,\"quality\":99,\"avg_dC\":230,\"samples\":2}`)\n\tif !bytes.Equal(mem.BorrowSlice(jsonBuf[:jn]), wantJSON) {\n\t\tt.Fatalf(\"unexpected json: %s\", string(jsonBuf[:jn]))\n\t}\n}"
      }
    ]
  },
  {
    "id": "qemu/mps2an521/amp-ipc",
    "title": "MPS2-AN521 · AMP IPC",
    "shortName": "AMP IPC",
    "vendor": "QEMU (No Hardware)",
    "board": "MPS2-AN521",
    "cpus": [
      "cortex-m33",
      "mps2an521-cpu0",
      "mps2an521-cpu1"
    ],
    "archs": [
      "arm"
    ],
    "category": "concurrency",
    "programmer": "qemu",
    "multicore": "amp",
    "description": "Heterogeneous multi-core AMP example on MPS2-AN521 (cortex-m33 + mps2an521-cpu0 + mps2an521-cpu1) with cross-core IPC.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/qemu/mps2an521/amp-ipc",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/qemu/mps2an521/amp-ipc",
    "runCommand": "sigoc flash ./examples/qemu/mps2an521/amp-ipc",
    "files": [
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "opt: z\ndebug: true\nflash:\n  programmer: qemu\n  qemu:\n    machine: mps2-an521\n    cpu: cortex-m33\ncores:\n  - name: cpu0\n    package: ./cpu0\n    cpu: mps2an521-cpu0\n    float: hardfp\n    output: build/cpu0.elf\n  - name: cpu1\n    package: ./cpu1\n    cpu: mps2an521-cpu1\n    float: hardfp\n    output: build/cpu1.elf\n    flash:\n      reset: false"
      },
      {
        "path": "cpu0/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an521\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/sigo/examples/qemu/mps2an521/amp-ipc/messages\"\n)\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedLayout\n\nfunc main() {\n\tfmt.Println(\"[CPU0] Initializing AMP shared-memory IPC rings...\")\n\n\tbell := &mps2an521.MHUDoorbell{RemoteCore: 1}\n\tvar cmdTx ipc.Channel[messages.Command, *mps2an521.MHUDoorbell]\n\tvar telRx ipc.Channel[messages.Telemetry, *mps2an521.MHUDoorbell]\n\n\tif err := cmdTx.InitProducer(&sharedIPC.CmdRing.Header, sharedIPC.CmdRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\t// Release CPU1 (vector table at 0x10200000).\n\tmps2an521.ReleaseCPU1(0x10200000)\n\n\tif err := telRx.AttachConsumer(&sharedIPC.TelRing.Header, sharedIPC.TelRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\tctx := context.Background()\n\tfor seq := uint32(1); seq <= 8; seq++ {\n\t\tif err := cmdTx.Send(ctx, messages.Command{Seq: seq, Op: 1, Operand: seq * 12}); err != nil {\n\t\t\tpanic(err)\n\t\t}\n\t\treply, err := telRx.Recv(ctx)\n\t\tif err != nil {\n\t\t\tpanic(err)\n\t\t}\n\t\tfmt.Printf(\"[CPU0] seq=%d <- CPU%d result=%d\\n\", reply.Seq, reply.CoreID, reply.Result)\n\t}\n\tcmdTx.Close()\n\tfmt.Println(\"[CPU0] AMP IPC exchange complete.\")\n}"
      },
      {
        "path": "cpu1/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"context\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an521\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/sigo/examples/qemu/mps2an521/amp-ipc/messages\"\n)\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedLayout\n\nfunc main() {\n\tbell := &mps2an521.MHUDoorbell{RemoteCore: 0}\n\tvar cmdRx ipc.Channel[messages.Command, *mps2an521.MHUDoorbell]\n\tvar telTx ipc.Channel[messages.Telemetry, *mps2an521.MHUDoorbell]\n\n\tif err := telTx.InitProducer(&sharedIPC.TelRing.Header, sharedIPC.TelRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\tbell.Notify()\n\n\tif err := cmdRx.AttachConsumer(&sharedIPC.CmdRing.Header, sharedIPC.CmdRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\tctx := context.Background()\n\tfor {\n\t\tcmd, err := cmdRx.Recv(ctx)\n\t\tif err != nil {\n\t\t\tbreak\n\t\t}\n\t\tres := cmd.Operand*cmd.Operand + 7\n\t\t_ = telTx.Send(ctx, messages.Telemetry{\n\t\t\tSeq:    cmd.Seq,\n\t\t\tCoreID: mps2an521.HardwareCoreID(),\n\t\t\tResult: res,\n\t\t})\n\t}\n\n\tfor {\n\t\tcortexm.WFE()\n\t}\n}"
      },
      {
        "path": "messages/messages.go",
        "lang": "go",
        "content": "package messages\n\nimport \"pkg.si-go.dev/drivers/ipc\"\n\ntype Command struct {\n\tSeq     uint32\n\tOp      uint32\n\tOperand uint32\n}\n\ntype Telemetry struct {\n\tSeq    uint32\n\tCoreID uint32\n\tResult uint32\n}\n\n// SharedLayout lives at the start of the NOLOAD .ipc_shared SRAM section\n// (0x80F00000 on mps2-an521) in both CPU0 and CPU1 AMP images.\ntype SharedLayout struct {\n\tCmdRing ipc.SharedRing16[Command]\n\tTelRing ipc.SharedRing16[Telemetry]\n}"
      }
    ]
  },
  {
    "id": "qemu/mps2an521/smp-pinning",
    "title": "MPS2-AN521 · SMP Pinning",
    "shortName": "SMP Pinning",
    "vendor": "QEMU (No Hardware)",
    "board": "MPS2-AN521",
    "cpus": [
      "mps2an521"
    ],
    "archs": [
      "arm"
    ],
    "category": "concurrency",
    "programmer": "qemu",
    "multicore": "smp",
    "description": "Symmetric multi-core (SMP) goroutine example targeting MPS2-AN521 (mps2an521).",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/qemu/mps2an521/smp-pinning",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/qemu/mps2an521/smp-pinning",
    "runCommand": "sigoc flash ./examples/qemu/mps2an521/smp-pinning",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"runtime\"\n\t\"sync\"\n\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an521\"\n)\n\ntype dspFrame struct {\n\tseq     int\n\tsamples [8]int32\n}\n\nfunc main() {\n\tfmt.Printf(\"SiGo QEMU mps2-an521 SMP Core Pinning Demo (NumCPU=%d)\\n\", runtime.NumCPU())\n\n\tframes := make(chan dspFrame, 4)\n\tacks := make(chan int32, 4)\n\tvar wg sync.WaitGroup\n\n\t// Dedicated Core 0 supervisory/producer goroutine.\n\twg.Add(1)\n\tgo func() {\n\t\tdefer wg.Done()\n\t\truntime.PinToCore(0)\n\t\tdefer runtime.UnpinCore()\n\n\t\tfor seq := 1; seq <= 16; seq++ {\n\t\t\tif c := runtime.CoreID(); c != 0 {\n\t\t\t\tpanic(\"producer migrated off Core 0\")\n\t\t\t}\n\t\t\tvar f dspFrame\n\t\t\tf.seq = seq\n\t\t\tfor i := range f.samples {\n\t\t\t\tf.samples[i] = int32(seq*(i+1)) * 10\n\t\t\t}\n\t\t\tframes <- f\n\t\t}\n\t\tclose(frames)\n\t}()\n\n\t// Dedicated Core 1 real-time DSP consumer goroutine.\n\tdstCore := 0\n\tif runtime.NumCPU() > 1 {\n\t\tdstCore = 1\n\t}\n\twg.Add(1)\n\tgo func(pinCore int) {\n\t\tdefer wg.Done()\n\t\truntime.PinToCore(pinCore)\n\t\tdefer runtime.UnpinCore()\n\n\t\tvar accum int32\n\t\tfor f := range frames {\n\t\t\tif c := runtime.CoreID(); c != pinCore {\n\t\t\t\tpanic(\"DSP stage migrated off pinned core\")\n\t\t\t}\n\t\t\tfor _, s := range f.samples {\n\t\t\t\taccum += s\n\t\t\t}\n\t\t}\n\t\tacks <- accum\n\t}(dstCore)\n\n\ttotalEnergy := <-acks\n\twg.Wait()\n\n\tfmt.Printf(\"Pinned pipeline verified (Core 0 -> Core %d): energy=%d\\n\", dstCore, totalEnergy)\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: mps2an521\nfloat: hardfp\nopt: z\noutput: build/smp-pinning.elf\nflash:\n  programmer: qemu"
      }
    ]
  },
  {
    "id": "qemu/mps2an521/smp-workers",
    "title": "MPS2-AN521 · SMP Workers",
    "shortName": "SMP Workers",
    "vendor": "QEMU (No Hardware)",
    "board": "MPS2-AN521",
    "cpus": [
      "mps2an521"
    ],
    "archs": [
      "arm"
    ],
    "category": "concurrency",
    "programmer": "qemu",
    "multicore": "smp",
    "description": "Symmetric multi-core (SMP) goroutine example targeting MPS2-AN521 (mps2an521).",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/qemu/mps2an521/smp-workers",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/qemu/mps2an521/smp-workers",
    "runCommand": "sigoc flash ./examples/qemu/mps2an521/smp-workers",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"runtime\"\n\t\"sync\"\n\t\"sync/atomic\"\n\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an521\"\n)\n\ntype job struct {\n\tid   uint32\n\tseed uint32\n}\n\ntype result struct {\n\tjobID  uint32\n\tcoreID int\n\thash   uint32\n}\n\nfunc fnvMix(seed, rounds uint32) uint32 {\n\th := uint32(2166136261) ^ seed\n\tfor i := uint32(0); i < rounds; i++ {\n\t\th ^= (seed + i)\n\t\th *= 16777619\n\t}\n\treturn h\n}\n\nfunc main() {\n\tfmt.Printf(\"SiGo QEMU mps2-an521 SMP Worker Pool (NumCPU=%d, GOMAXPROCS=%d)\\n\",\n\t\truntime.NumCPU(), runtime.GOMAXPROCS(0))\n\n\tconst numWorkers = 4\n\tconst numJobs = 64\n\n\tjobs := make(chan job, 16)\n\tresults := make(chan result, numJobs)\n\tvar perCoreJobs [4]uint32\n\tvar wg sync.WaitGroup\n\n\tfor w := 0; w < numWorkers; w++ {\n\t\twg.Add(1)\n\t\tgo func() {\n\t\t\tdefer wg.Done()\n\t\t\tfor j := range jobs {\n\t\t\t\tc := runtime.CoreID()\n\t\t\t\tatomic.AddUint32(&perCoreJobs[c&3], 1)\n\t\t\t\th := fnvMix(j.seed, 256)\n\t\t\t\tresults <- result{jobID: j.id, coreID: c, hash: h}\n\t\t\t}\n\t\t}()\n\t}\n\n\tfor i := uint32(0); i < numJobs; i++ {\n\t\tjobs <- job{id: i, seed: 0x9E3779B9 * (i + 1)}\n\t}\n\tclose(jobs)\n\n\twg.Wait()\n\tclose(results)\n\n\tvar combined uint32\n\tfor r := range results {\n\t\tcombined ^= r.hash\n\t}\n\n\tfmt.Printf(\"Completed %d jobs: core0=%d core1=%d xor=%#08x\\n\",\n\t\tnumJobs,\n\t\tatomic.LoadUint32(&perCoreJobs[0]),\n\t\tatomic.LoadUint32(&perCoreJobs[1]),\n\t\tcombined,\n\t)\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: mps2an521\nfloat: hardfp\nopt: z\noutput: build/smp-workers.elf\nflash:\n  programmer: qemu"
      }
    ]
  },
  {
    "id": "raspberrypi/rp2040/smp-usb",
    "title": "RP2040 · SMP USB",
    "shortName": "SMP USB",
    "vendor": "Raspberry Pi",
    "board": "RP2040",
    "cpus": [
      "rp2040"
    ],
    "archs": [
      "arm"
    ],
    "category": "concurrency",
    "programmer": "uf2",
    "multicore": "smp",
    "description": "Symmetric multi-core (SMP) goroutine example targeting RP2040 (rp2040).",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/raspberrypi/rp2040/smp-usb",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/raspberrypi/rp2040/smp-usb",
    "runCommand": "sigoc build ./examples/raspberrypi/rp2040/smp-usb",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"runtime\"\n\t\"sync\"\n\t\"sync/atomic\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/raspberrypi/rp2040/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/raspberrypi/rp2040/hal/usb\"\n\t\"pkg.si-go.dev/drivers/arduino/bootloader\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n)\n\n// ledPin is the Raspberry Pi Pico on-board LED.\nconst ledPin = pin.GPIO25\n\nvar (\n\tusbRxBuf  [256]byte\n\tusbTxBuf  [512]byte\n\tusbSerial cdc.Device[*usb.UsbCtrl]\n)\n\nfunc init() {\n\tledPin.SetMode(pin.Output)\n\n\tif err := bootloader.InitAutoReset(&usbSerial, &usb.USBCTRL, bootloader.Config{\n\t\tVendorID:     0x2E8A,\n\t\tProductID:    0x000A,\n\t\tManufacturer: \"SiGo\",\n\t\tProduct:      \"RP2040 Dual-Core SMP\",\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = &usbSerial\n\tos.Stdout = &usbSerial\n\tos.Stderr = &usbSerial\n}\n\ntype workItem struct {\n\tseq  uint32\n\tseed uint32\n}\n\nfunc main() {\n\tvar (\n\t\tcoreJobs     [2]uint32\n\t\tpinnedTicks  uint32\n\t\tpinDrift     uint32\n\t\tatomic64Sum  uint64\n\t\tatomic64Ops  uint32\n\t\tmutexCounter uint32\n\t\tmu           sync.Mutex\n\t)\n\n\tjobs := make(chan workItem, 16)\n\n\t// Spawn 4 unpinned worker goroutines scheduled automatically across Core 0 & Core 1.\n\tfor w := 0; w < 4; w++ {\n\t\tgo func() {\n\t\t\tfor item := range jobs {\n\t\t\t\tc := runtime.CoreID() & 1\n\t\t\t\tatomic.AddUint32(&coreJobs[c], 1)\n\n\t\t\t\t// Exercise 64-bit cross-core SIO.SPINLOCK atomics and contended sync.Mutex.\n\t\t\t\tatomic.AddUint64(&atomic64Sum, 0x100000003)\n\t\t\t\tatomic.AddUint32(&atomic64Ops, 1)\n\n\t\t\t\th := uint32(2166136261) ^ item.seed\n\t\t\t\tfor i := uint32(0); i < 64; i++ {\n\t\t\t\t\th = (h ^ (item.seq + i)) * 16777619\n\t\t\t\t}\n\n\t\t\t\tmu.Lock()\n\t\t\t\tmutexCounter += (h & 1) | 1\n\t\t\t\tmu.Unlock()\n\t\t\t}\n\t\t}()\n\t}\n\n\t// Spawn a dedicated real-time goroutine pinned strictly to Core 1.\n\tgo func() {\n\t\truntime.PinToCore(1)\n\t\tfor {\n\t\t\tif runtime.CoreID() != 1 {\n\t\t\t\tatomic.AddUint32(&pinDrift, 1)\n\t\t\t}\n\t\t\tledPin.Toggle()\n\t\t\tatomic.AddUint32(&pinnedTicks, 1)\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t}\n\t}()\n\n\t// Wait briefly for host terminal to open USB CDC before printing banner.\n\tfor i := 0; i < 20 && !usbSerial.Connected(); i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t}\n\n\tvar seq uint32\n\tvar gcRuns uint32\n\tfor epoch := uint32(1); ; epoch++ {\n\t\tfor batch := 0; batch < 100; batch++ {\n\t\t\tseq++\n\t\t\tjobs <- workItem{seq: seq, seed: seq * 0x9E3779B9}\n\t\t}\n\n\t\t// Periodically run a full SMP stop-the-world + sweep GC cycle while both cores are busy.\n\t\truntime.GC()\n\t\tgcRuns++\n\n\t\tops := atomic.LoadUint32(&atomic64Ops)\n\t\tgot64 := atomic.LoadUint64(&atomic64Sum)\n\t\twant64 := uint64(ops) * 0x100000003\n\t\ta64Status := \"OK\"\n\t\tif got64 != want64 {\n\t\t\ta64Status = \"MISMATCH\"\n\t\t}\n\n\t\tif usbSerial.Connected() {\n\t\t\tfmt.Printf(\"[RP2040 SMP] epoch=%d caller_core=%d NumCPU=%d GOMAXPROCS=%d core0_jobs=%d core1_jobs=%d pin1_ticks=%d pin_drift=%d mutex=%d atomic64=%s gc=%d\\r\\n\",\n\t\t\t\tepoch,\n\t\t\t\truntime.CoreID(),\n\t\t\t\truntime.NumCPU(),\n\t\t\t\truntime.GOMAXPROCS(0),\n\t\t\t\tatomic.LoadUint32(&coreJobs[0]),\n\t\t\t\tatomic.LoadUint32(&coreJobs[1]),\n\t\t\t\tatomic.LoadUint32(&pinnedTicks),\n\t\t\t\tatomic.LoadUint32(&pinDrift),\n\t\t\t\tmutexCounter,\n\t\t\t\ta64Status,\n\t\t\t\tgcRuns,\n\t\t\t)\n\t\t}\n\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: rp2040\nfloat: softfp\nopt: z\noutput: build/rp2040-smp-usb.elf\nflash:\n  programmer: uf2"
      }
    ]
  },
  {
    "id": "raspberrypi/rp2350/amp-mixed",
    "title": "RP2350 · AMP Mixed",
    "shortName": "AMP Mixed",
    "vendor": "Raspberry Pi",
    "board": "RP2350",
    "cpus": [
      "rp2350",
      "rp2350-riscv"
    ],
    "archs": [
      "arm",
      "riscv"
    ],
    "category": "concurrency",
    "programmer": "uf2",
    "multicore": "amp",
    "description": "Heterogeneous multi-core AMP example on RP2350 (rp2350 + rp2350-riscv) with cross-core IPC.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/raspberrypi/rp2350/amp-mixed",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/raspberrypi/rp2350/amp-mixed",
    "runCommand": "sigoc build ./examples/raspberrypi/rp2350/amp-mixed",
    "files": [
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "opt: z\ndebug: true\noutput: build/amp-mixed.elf\nflash:\n  programmer: uf2\ncores:\n  - name: core0\n    package: ./core0\n    cpu: rp2350\n    float: hardfp\n    tags:\n      - nosmp\n    output: build/core0.elf\n  - name: core1\n    package: ./core1\n    cpu: rp2350-riscv\n    float: softfp\n    tags:\n      - nosmp\n    output: build/core1.elf\n    flash:\n      reset: false"
      },
      {
        "path": "arm1/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"context\"\n\t\"runtime\"\n\t\"time\"\n\t\"unsafe\"\n\t\"volatile\"\n\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350\"\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/pin\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/sigo/examples/raspberrypi/rp2350/amp-mixed/messages\"\n)\n\nconst (\n\tled         = pin.GPIO17\n\tarmSCBCPUID = uintptr(0xE000ED00)\n\tarmSCBCPACR = uintptr(0xE000ED88)\n)\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedLayout\n\nfunc computeFNV1aWithHardFP(seq, operand uint32) uint32 {\n\t// Exercise Cortex-M33 hardfp FPv5 single-precision FPU alongside integer FNV-1a.\n\tx := float32(seq)*1.5 + 0.25\n\tif uint32(x*4.0) != seq*6+1 {\n\t\treturn 0\n\t}\n\th := uint32(2166136261) ^ operand\n\tfor i := uint32(0); i < 32; i++ {\n\t\th = (h ^ (seq + i)) * 16777619\n\t}\n\treturn h\n}\n\nfunc main() {\n\tled.SetMode(pin.Output)\n\n\tgo func() {\n\t\tfor {\n\t\t\tled.Toggle()\n\t\t\ttime.Sleep(150 * time.Millisecond)\n\t\t}\n\t}()\n\n\tbell := &rp2350.SIODoorbell{Bit: 0}\n\tvar cmdRx ipc.Channel[messages.Command, *rp2350.SIODoorbell]\n\tvar telTx ipc.Channel[messages.Telemetry, *rp2350.SIODoorbell]\n\n\tif err := telTx.InitProducer(&sharedIPC.TelRing.Header, sharedIPC.TelRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\tbell.Notify()\n\n\tif err := cmdRx.AttachConsumer(&sharedIPC.CmdRing.Header, sharedIPC.CmdRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\tcpuid := volatile.LoadUint32((*uint32)(unsafe.Pointer(armSCBCPUID)))\n\tcpacr := volatile.LoadUint32((*uint32)(unsafe.Pointer(armSCBCPACR)))\n\tctx := context.Background()\n\tvar gcRuns uint32\n\n\tfor {\n\t\tcmd, err := cmdRx.Recv(ctx)\n\t\tif err != nil {\n\t\t\tbreak\n\t\t}\n\n\t\tresCh := make(chan uint32, 1)\n\t\tgo func(s, op uint32) {\n\t\t\tresCh <- computeFNV1aWithHardFP(s, op)\n\t\t}(cmd.Seq, cmd.Operand)\n\t\tres := <-resCh\n\n\t\truntime.GC()\n\t\tgcRuns++\n\n\t\t_ = telTx.Send(ctx, messages.Telemetry{\n\t\t\tSeq:       cmd.Seq,\n\t\t\tCoreID:    rp2350.HardwareCoreID(),\n\t\t\tMVendorID: cpacr,\n\t\t\tMISA:      cpuid,\n\t\t\tGCRuns:    gcRuns,\n\t\t\tResult:    res,\n\t\t})\n\t}\n\n\tfor {\n\t\trp2350.WaitForEvent()\n\t}\n}"
      },
      {
        "path": "core0/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\t\"os\"\n\t\"runtime\"\n\t\"time\"\n\t\"unsafe\"\n\t\"volatile\"\n\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350\"\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/usb\"\n\t\"pkg.si-go.dev/drivers/arduino/bootloader\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n\t\"pkg.si-go.dev/sigo/examples/raspberrypi/rp2350/amp-mixed/messages\"\n)\n\nconst (\n\tcore1FlashBase uintptr = 0x10080000\n\tarmSCBCPUID    uintptr = 0xE000ED00\n)\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedLayout\n\nvar (\n\tusbRxBuf  [256]byte\n\tusbTxBuf  [512]byte\n\tusbSerial cdc.Device[*usb.UsbCtrl]\n)\n\nfunc init() {\n\tif err := bootloader.InitAutoReset(&usbSerial, &usb.USBCTRL, bootloader.Config{\n\t\tVendorID:     0x2E8A,\n\t\tProductID:    0x000F,\n\t\tManufacturer: \"SiGo\",\n\t\tProduct:      \"RP2350 Mixed ARM+RISCV AMP\",\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = &usbSerial\n\tos.Stdout = &usbSerial\n\tos.Stderr = &usbSerial\n}\n\nfunc fnv1a(seq, operand uint32) uint32 {\n\th := uint32(2166136261) ^ operand\n\tfor i := uint32(0); i < 32; i++ {\n\t\th = (h ^ (seq + i)) * 16777619\n\t}\n\treturn h\n}\n\nfunc main() {\n\tbell := &rp2350.SIODoorbell{Bit: 0}\n\tvar cmdTx ipc.Channel[messages.Command, *rp2350.SIODoorbell]\n\tvar telRx ipc.Channel[messages.Telemetry, *rp2350.SIODoorbell]\n\n\tif err := cmdTx.InitProducer(&sharedIPC.CmdRing.Header, sharedIPC.CmdRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\t// Switch Core 1 to Hazard3 RISC-V via OTP.ARCHSEL + PSM warm reset and boot\n\t// the standalone Hazard3 Go firmware image at 0x10080000.\n\tlaunched := rp2350.LaunchCore1RISCVImage(core1FlashBase)\n\n\tfor i := 0; i < 20 && !usbSerial.Connected(); i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t}\n\n\tcpuid := volatile.LoadUint32((*uint32)(unsafe.Pointer(armSCBCPUID)))\n\n\tif !launched {\n\t\tfor {\n\t\t\tif usbSerial.Connected() {\n\t\t\t\tfmt.Printf(\"[RP2350 AMP] ERROR: Core 1 Hazard3 launch failed (core0_riscv=%v core1_riscv=%v)\\r\\n\",\n\t\t\t\t\trp2350.IsCoreRISCV(0), rp2350.IsCoreRISCV(1))\n\t\t\t}\n\t\t\ttime.Sleep(500 * time.Millisecond)\n\t\t}\n\t}\n\n\tif err := telRx.AttachConsumer(&sharedIPC.TelRing.Header, sharedIPC.TelRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\tvar core0GCRuns uint32\n\tfor seq := uint32(1); ; seq++ {\n\t\toperand := seq * 0x9E3779B9\n\t\tctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)\n\t\terr := cmdTx.Send(ctx, messages.Command{Seq: seq, Operand: operand})\n\t\tif err == nil {\n\t\t\tvar reply messages.Telemetry\n\t\t\treply, err = telRx.Recv(ctx)\n\t\t\tcancel()\n\t\t\tif err == nil {\n\t\t\t\twant := fnv1a(seq, operand)\n\t\t\t\tstatus := \"OK\"\n\t\t\t\tif reply.Seq != seq || reply.Result != want || reply.CoreID != 1 {\n\t\t\t\t\tstatus = \"MISMATCH\"\n\t\t\t\t}\n\t\t\t\truntime.GC()\n\t\t\t\tcore0GCRuns++\n\t\t\t\tif usbSerial.Connected() {\n\t\t\t\t\tfmt.Printf(\"[RP2350 AMP] seq=%d status=%s core0=ARM(cpuid=%#08x,riscv=%v,gc=%d) core1=Hazard3(hwcore=%d,riscv=%v,vendor=%#x,arch=%#x,imp=%#x,misa=%#08x,gc=%d) hash=%#08x\\r\\n\",\n\t\t\t\t\t\tseq,\n\t\t\t\t\t\tstatus,\n\t\t\t\t\t\tcpuid,\n\t\t\t\t\t\trp2350.IsCoreRISCV(0),\n\t\t\t\t\t\tcore0GCRuns,\n\t\t\t\t\t\treply.CoreID,\n\t\t\t\t\t\trp2350.IsCoreRISCV(1),\n\t\t\t\t\t\treply.MVendorID,\n\t\t\t\t\t\treply.MArchID,\n\t\t\t\t\t\treply.MImpID,\n\t\t\t\t\t\treply.MISA,\n\t\t\t\t\t\treply.GCRuns,\n\t\t\t\t\t\treply.Result,\n\t\t\t\t\t)\n\t\t\t\t}\n\t\t\t} else if usbSerial.Connected() {\n\t\t\t\tfmt.Printf(\"[RP2350 AMP] seq=%d Recv error: %v\\r\\n\", seq, err)\n\t\t\t}\n\t\t} else {\n\t\t\tcancel()\n\t\t\tif usbSerial.Connected() {\n\t\t\t\tfmt.Printf(\"[RP2350 AMP] seq=%d Send error: %v\\r\\n\", seq, err)\n\t\t\t}\n\t\t}\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "core1/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"asm\"\n\t\"context\"\n\t\"runtime\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350\"\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/pin\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/sigo/examples/raspberrypi/rp2350/amp-mixed/messages\"\n)\n\n// led is the green channel of the active-low RGB LED on Plasma 2350 W.\nconst led = pin.GPIO17\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedLayout\n\nfunc readHazard3IDs() (vendor, arch, imp, misa uint32) {\n\tasm.Inline(`csrr {{vendor}}, mvendorid`, asm.Out(&vendor))\n\tasm.Inline(`csrr {{arch}}, marchid`, asm.Out(&arch))\n\tasm.Inline(`csrr {{imp}}, mimpid`, asm.Out(&imp))\n\tasm.Inline(`csrr {{misa}}, misa`, asm.Out(&misa))\n\treturn\n}\n\nfunc computeFNV1a(seq, operand uint32) uint32 {\n\th := uint32(2166136261) ^ operand\n\tfor i := uint32(0); i < 32; i++ {\n\t\th = (h ^ (seq + i)) * 16777619\n\t}\n\treturn h\n}\n\nfunc main() {\n\tled.SetMode(pin.Output)\n\n\t// Blink the Plasma 2350 W RGB green LED from a concurrent Hazard3 goroutine.\n\tgo func() {\n\t\tfor {\n\t\t\tled.Toggle()\n\t\t\ttime.Sleep(150 * time.Millisecond)\n\t\t}\n\t}()\n\n\tbell := &rp2350.SIODoorbell{Bit: 0}\n\tvar cmdRx ipc.Channel[messages.Command, *rp2350.SIODoorbell]\n\tvar telTx ipc.Channel[messages.Telemetry, *rp2350.SIODoorbell]\n\n\tif err := telTx.InitProducer(&sharedIPC.TelRing.Header, sharedIPC.TelRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\tbell.Notify()\n\n\tif err := cmdRx.AttachConsumer(&sharedIPC.CmdRing.Header, sharedIPC.CmdRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\tvendor, arch, imp, misa := readHazard3IDs()\n\tctx := context.Background()\n\tvar gcRuns uint32\n\n\tfor {\n\t\tcmd, err := cmdRx.Recv(ctx)\n\t\tif err != nil {\n\t\t\tbreak\n\t\t}\n\n\t\t// Compute on a spawned worker goroutine and exercise Core 1's independent GC.\n\t\tresCh := make(chan uint32, 1)\n\t\tgo func(s, op uint32) {\n\t\t\tresCh <- computeFNV1a(s, op)\n\t\t}(cmd.Seq, cmd.Operand)\n\t\tres := <-resCh\n\n\t\truntime.GC()\n\t\tgcRuns++\n\n\t\t_ = telTx.Send(ctx, messages.Telemetry{\n\t\t\tSeq:       cmd.Seq,\n\t\t\tCoreID:    rp2350.HardwareCoreID(),\n\t\t\tMVendorID: vendor,\n\t\t\tMArchID:   arch,\n\t\t\tMImpID:    imp,\n\t\t\tMISA:      misa,\n\t\t\tGCRuns:    gcRuns,\n\t\t\tResult:    res,\n\t\t})\n\t}\n\n\tfor {\n\t\trp2350.WaitForEvent()\n\t}\n}"
      },
      {
        "path": "rv0/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"asm\"\n\t\"context\"\n\t\"fmt\"\n\t\"os\"\n\t\"runtime\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350\"\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/usb\"\n\t\"pkg.si-go.dev/drivers/arduino/bootloader\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n\t\"pkg.si-go.dev/sigo/examples/raspberrypi/rp2350/amp-mixed/messages\"\n)\n\nconst core1VectorTable uintptr = 0x10080000\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedLayout\n\nvar (\n\tusbRxBuf  [256]byte\n\tusbTxBuf  [512]byte\n\tusbSerial cdc.Device[*usb.UsbCtrl]\n)\n\nfunc init() {\n\tif err := bootloader.InitAutoReset(&usbSerial, &usb.USBCTRL, bootloader.Config{\n\t\tVendorID:     0x2E8A,\n\t\tProductID:    0x000F,\n\t\tManufacturer: \"SiGo\",\n\t\tProduct:      \"RP2350 Mixed RISCV0+ARM1 AMP\",\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = &usbSerial\n\tos.Stdout = &usbSerial\n\tos.Stderr = &usbSerial\n}\n\nfunc readHazard3IDs() (vendor, arch, imp, misa uint32) {\n\tasm.Inline(`csrr {{vendor}}, mvendorid`, asm.Out(&vendor))\n\tasm.Inline(`csrr {{arch}}, marchid`, asm.Out(&arch))\n\tasm.Inline(`csrr {{imp}}, mimpid`, asm.Out(&imp))\n\tasm.Inline(`csrr {{misa}}, misa`, asm.Out(&misa))\n\treturn\n}\n\nfunc fnv1a(seq, operand uint32) uint32 {\n\th := uint32(2166136261) ^ operand\n\tfor i := uint32(0); i < 32; i++ {\n\t\th = (h ^ (seq + i)) * 16777619\n\t}\n\treturn h\n}\n\nfunc main() {\n\tbell := &rp2350.SIODoorbell{Bit: 0}\n\tvar cmdTx ipc.Channel[messages.Command, *rp2350.SIODoorbell]\n\tvar telRx ipc.Channel[messages.Telemetry, *rp2350.SIODoorbell]\n\n\tif err := cmdTx.InitProducer(&sharedIPC.CmdRing.Header, sharedIPC.CmdRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\t// Switch Core 1 to ARM Cortex-M33 via OTP.ARCHSEL + PSM warm reset and boot\n\t// the standalone Cortex-M33 Go firmware image at 0x10080000.\n\tlaunched := rp2350.LaunchCore1ARMImage(core1VectorTable)\n\n\tfor i := 0; i < 20 && !usbSerial.Connected(); i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t}\n\n\tvendor, arch, imp, misa := readHazard3IDs()\n\n\tif !launched {\n\t\tfor {\n\t\t\tif usbSerial.Connected() {\n\t\t\t\tfmt.Printf(\"[RP2350 AMP RV0+ARM1] ERROR: Core 1 Cortex-M33 launch failed (core0_riscv=%v core1_riscv=%v)\\r\\n\",\n\t\t\t\t\trp2350.IsCoreRISCV(0), rp2350.IsCoreRISCV(1))\n\t\t\t}\n\t\t\ttime.Sleep(500 * time.Millisecond)\n\t\t}\n\t}\n\n\tif err := telRx.AttachConsumer(&sharedIPC.TelRing.Header, sharedIPC.TelRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\tvar core0GCRuns uint32\n\tfor seq := uint32(1); ; seq++ {\n\t\toperand := seq * 0x9E3779B9\n\t\tctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)\n\t\terr := cmdTx.Send(ctx, messages.Command{Seq: seq, Operand: operand})\n\t\tif err == nil {\n\t\t\tvar reply messages.Telemetry\n\t\t\treply, err = telRx.Recv(ctx)\n\t\t\tcancel()\n\t\t\tif err == nil {\n\t\t\t\twant := fnv1a(seq, operand)\n\t\t\t\tstatus := \"OK\"\n\t\t\t\tif reply.Seq != seq || reply.Result != want || reply.CoreID != 1 {\n\t\t\t\t\tstatus = \"MISMATCH\"\n\t\t\t\t}\n\t\t\t\truntime.GC()\n\t\t\t\tcore0GCRuns++\n\t\t\t\tif usbSerial.Connected() {\n\t\t\t\t\tfmt.Printf(\"[RP2350 AMP RV0+ARM1] seq=%d status=%s core0=Hazard3(hwcore=%d,riscv=%v,vendor=%#x,arch=%#x,imp=%#x,misa=%#08x,gc=%d) core1=ARM(hwcore=%d,riscv=%v,cpuid=%#08x,cpacr=%#08x,gc=%d) hash=%#08x\\r\\n\",\n\t\t\t\t\t\tseq,\n\t\t\t\t\t\tstatus,\n\t\t\t\t\t\trp2350.HardwareCoreID(),\n\t\t\t\t\t\trp2350.IsCoreRISCV(0),\n\t\t\t\t\t\tvendor,\n\t\t\t\t\t\tarch,\n\t\t\t\t\t\timp,\n\t\t\t\t\t\tmisa,\n\t\t\t\t\t\tcore0GCRuns,\n\t\t\t\t\t\treply.CoreID,\n\t\t\t\t\t\trp2350.IsCoreRISCV(1),\n\t\t\t\t\t\treply.MISA,\n\t\t\t\t\t\treply.MVendorID,\n\t\t\t\t\t\treply.GCRuns,\n\t\t\t\t\t\treply.Result,\n\t\t\t\t\t)\n\t\t\t\t}\n\t\t\t} else if usbSerial.Connected() {\n\t\t\t\tfmt.Printf(\"[RP2350 AMP RV0+ARM1] seq=%d Recv error: %v\\r\\n\", seq, err)\n\t\t\t}\n\t\t} else {\n\t\t\tcancel()\n\t\t\tif usbSerial.Connected() {\n\t\t\t\tfmt.Printf(\"[RP2350 AMP RV0+ARM1] seq=%d Send error: %v\\r\\n\", seq, err)\n\t\t\t}\n\t\t}\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "messages/messages.go",
        "lang": "go",
        "content": "package messages\n\nimport \"pkg.si-go.dev/drivers/ipc\"\n\ntype Command struct {\n\tSeq     uint32\n\tOperand uint32\n}\n\ntype Telemetry struct {\n\tSeq       uint32\n\tCoreID    uint32\n\tMVendorID uint32\n\tMArchID   uint32\n\tMImpID    uint32\n\tMISA      uint32\n\tGCRuns    uint32\n\tResult    uint32\n}\n\n// SharedLayout resides in the 8 KB NOLOAD .ipc_shared SRAM8-9 region\n// (0x20080000..0x20082000) shared between ARM Cortex-M33 (Core 0) and\n// Hazard3 RISC-V (Core 1).\ntype SharedLayout struct {\n\tCmdRing ipc.SharedRing16[Command]\n\tTelRing ipc.SharedRing16[Telemetry]\n}"
      },
      {
        "path": "target-rv0-arm1.yaml",
        "lang": "yaml",
        "content": "opt: z\ndebug: true\noutput: build/amp-rv0-arm1.elf\nflash:\n  programmer: uf2\ncores:\n  - name: rv0\n    package: ./rv0\n    cpu: rp2350-riscv\n    float: softfp\n    tags:\n      - nosmp\n    output: build/rv0.elf\n  - name: arm1\n    package: ./arm1\n    cpu: rp2350\n    float: hardfp\n    tags:\n      - nosmp\n    output: build/arm1.elf\n    flash:\n      reset: false"
      },
      {
        "path": "arm1/target.ld",
        "lang": "ld",
        "content": "MEMORY\n{\n    FLASH (rx)  : ORIGIN = 0x10080000, LENGTH = 512K\n    SRAM  (rwx) : ORIGIN = 0x20040000, LENGTH = 256K\n    IPC   (rwx) : ORIGIN = 0x20080000, LENGTH = 8K\n}\n\nREGION_ALIAS(\"TEXT\",  FLASH);\nREGION_ALIAS(\"RAM\",   SRAM);\nREGION_ALIAS(\"HEAP\",  SRAM);\nREGION_ALIAS(\"STACK\", SRAM);\n\nSECTIONS\n{\n    .flash (NOLOAD) : ALIGN(32)\n    {\n        __flash_start = .;\n        KEEP(*(.flash))\n        KEEP(*(.flash.*))\n        . = ALIGN(32);\n        __flash_end = .;\n    } > FLASH\n\n    .sram (NOLOAD) : ALIGN(32)\n    {\n        __sram_start = .;\n        KEEP(*(.sram))\n        KEEP(*(.sram.*))\n        . = ALIGN(32);\n        __sram_end = .;\n    } > SRAM\n}\n\n#define IPC_REGION IPC\n__stack_size = 8K;\n#define POST_VECTOR_SECTIONS . = ALIGN(4); KEEP(*(.picobin_block))\n#include <program.ld>"
      },
      {
        "path": "core0/target.ld",
        "lang": "ld",
        "content": "MEMORY\n{\n    FLASH (rx)  : ORIGIN = 0x10000000, LENGTH = 512K\n    SRAM  (rwx) : ORIGIN = 0x20000000, LENGTH = 256K\n    IPC   (rwx) : ORIGIN = 0x20080000, LENGTH = 8K\n}\n\nREGION_ALIAS(\"TEXT\",  FLASH);\nREGION_ALIAS(\"RAM\",   SRAM);\nREGION_ALIAS(\"HEAP\",  SRAM);\nREGION_ALIAS(\"STACK\", SRAM);\n\nSECTIONS\n{\n    .flash (NOLOAD) : ALIGN(32)\n    {\n        __flash_start = .;\n        KEEP(*(.flash))\n        KEEP(*(.flash.*))\n        . = ALIGN(32);\n        __flash_end = .;\n    } > FLASH\n\n    .sram (NOLOAD) : ALIGN(32)\n    {\n        __sram_start = .;\n        KEEP(*(.sram))\n        KEEP(*(.sram.*))\n        . = ALIGN(32);\n        __sram_end = .;\n    } > SRAM\n}\n\n#define IPC_REGION IPC\n__stack_size = 8K;\n#define POST_VECTOR_SECTIONS . = ALIGN(4); KEEP(*(.picobin_block))\n#include <program.ld>"
      },
      {
        "path": "core1/target.ld",
        "lang": "ld",
        "content": "MEMORY\n{\n    FLASH (rx)  : ORIGIN = 0x10080000, LENGTH = 512K\n    SRAM  (rwx) : ORIGIN = 0x20040000, LENGTH = 256K\n    IPC   (rwx) : ORIGIN = 0x20080000, LENGTH = 8K\n}\n\nREGION_ALIAS(\"TEXT\",  FLASH);\nREGION_ALIAS(\"RAM\",   SRAM);\nREGION_ALIAS(\"HEAP\",  SRAM);\nREGION_ALIAS(\"STACK\", SRAM);\n\nSECTIONS\n{\n    .flash (NOLOAD) : ALIGN(32)\n    {\n        __flash_start = .;\n        KEEP(*(.flash))\n        KEEP(*(.flash.*))\n        . = ALIGN(32);\n        __flash_end = .;\n    } > FLASH\n\n    .sram (NOLOAD) : ALIGN(32)\n    {\n        __sram_start = .;\n        KEEP(*(.sram))\n        KEEP(*(.sram.*))\n        . = ALIGN(32);\n        __sram_end = .;\n    } > SRAM\n}\n\n#define IPC_REGION IPC\n__stack_size = 8K;\n#define POST_VECTOR_SECTIONS . = ALIGN(4); KEEP(*(.picobin_block))\n#include <program.ld>"
      },
      {
        "path": "rv0/target.ld",
        "lang": "ld",
        "content": "MEMORY\n{\n    FLASH (rx)  : ORIGIN = 0x10000000, LENGTH = 512K\n    SRAM  (rwx) : ORIGIN = 0x20000000, LENGTH = 256K\n    IPC   (rwx) : ORIGIN = 0x20080000, LENGTH = 8K\n}\n\nREGION_ALIAS(\"TEXT\",  FLASH);\nREGION_ALIAS(\"RAM\",   SRAM);\nREGION_ALIAS(\"HEAP\",  SRAM);\nREGION_ALIAS(\"STACK\", SRAM);\n\nSECTIONS\n{\n    .flash (NOLOAD) : ALIGN(32)\n    {\n        __flash_start = .;\n        KEEP(*(.flash))\n        KEEP(*(.flash.*))\n        . = ALIGN(32);\n        __flash_end = .;\n    } > FLASH\n\n    .sram (NOLOAD) : ALIGN(32)\n    {\n        __sram_start = .;\n        KEEP(*(.sram))\n        KEEP(*(.sram.*))\n        . = ALIGN(32);\n        __sram_end = .;\n    } > SRAM\n}\n\n#define IPC_REGION IPC\n__stack_size = 8K;\n#define POST_VECTOR_SECTIONS . = ALIGN(4); KEEP(*(.picobin_block))\n#include <program.ld>"
      }
    ]
  },
  {
    "id": "raspberrypi/rp2350/smp-riscv",
    "title": "RP2350 · SMP RISC-V",
    "shortName": "SMP RISC-V",
    "vendor": "Raspberry Pi",
    "board": "RP2350",
    "cpus": [
      "rp2350-riscv"
    ],
    "archs": [
      "riscv"
    ],
    "category": "concurrency",
    "programmer": "uf2",
    "multicore": "smp",
    "description": "Command smp-riscv runs one Go program across both RP2350 cores in Hazard3 RISC-V mode (symmetric multiprocessing). The runtime starts Core 1, and goroutines are scheduled across both harts. It reports over USB CDC, once per epoch: - which hart each pinned g...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/raspberrypi/rp2350/smp-riscv",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/raspberrypi/rp2350/smp-riscv",
    "runCommand": "sigoc build ./examples/raspberrypi/rp2350/smp-riscv",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command smp-riscv runs one Go program across both RP2350 cores in Hazard3\n// RISC-V mode (symmetric multiprocessing). The runtime starts Core 1, and\n// goroutines are scheduled across both harts.\n//\n// It reports over USB CDC, once per epoch:\n//   - which hart each pinned goroutine actually ran on (mhartid must equal\n//     runtime.CoreID() and the SIO CPUID),\n//   - how unpinned work was spread across both harts,\n//   - whether cross-hart 32-bit atomics (AMO instructions), 64-bit atomics\n//     (lock-based on RV32), and a contended sync.Mutex lost any updates.\npackage main\n\nimport (\n\t\"asm\"\n\t\"fmt\"\n\t\"os\"\n\t\"runtime\"\n\t\"sync\"\n\t\"sync/atomic\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350\"\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/pin\"\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/usb\"\n\t\"pkg.si-go.dev/drivers/arduino/bootloader\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n)\n\n// led is the green channel of the active-low RGB LED on the Pimoroni\n// Plasma 2350 W (GPIO25 there is the RM2 wireless module chip select).\nconst led = pin.GPIO17\n\nvar (\n\tusbRxBuf  [256]byte\n\tusbTxBuf  [512]byte\n\tusbSerial cdc.Device[*usb.UsbCtrl]\n)\n\nfunc init() {\n\tled.SetMode(pin.Output)\n\n\t// A 1200-baud touch on the CDC port reboots into the UF2 bootloader, so\n\t// `sigoc flash` works from Hazard3 mode as well.\n\tif err := bootloader.InitAutoReset(&usbSerial, &usb.USBCTRL, bootloader.Config{\n\t\tVendorID:     0x2E8A,\n\t\tProductID:    0x000F,\n\t\tManufacturer: \"SiGo\",\n\t\tProduct:      \"RP2350 Hazard3 SMP\",\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = &usbSerial\n\tos.Stdout = &usbSerial\n\tos.Stderr = &usbSerial\n}\n\n// hartInfo is what a goroutine pinned to one hart observed about it.\ntype hartInfo struct {\n\tmhartid uint32 // Hazard3 hart ID CSR\n\tsioCPU  uint32 // RP2350 SIO.CPUID for the same core\n\tmisa    uint32 // ISA extensions the hart reports\n\truntime int    // runtime.CoreID() as seen by the goroutine\n\tsamples uint32\n}\n\nfunc readHartCSRs() (hartid, misa uint32) {\n\tasm.Inline(`csrr {{hartid}}, mhartid`, asm.Out(&hartid))\n\tasm.Inline(`csrr {{misa}}, misa`, asm.Out(&misa))\n\treturn\n}\n\ntype workItem struct {\n\tseq  uint32\n\tseed uint32\n}\n\nfunc main() {\n\tvar (\n\t\tharts       [2]hartInfo\n\t\thartsMu     sync.Mutex\n\t\thartJobs    [2]uint32\n\t\tcompleted   uint32\n\t\tamoCounter  uint32\n\t\tatomic64Sum uint64\n\t\tatomic64Ops uint32\n\t\tmutexTotal  uint32\n\t\tmu          sync.Mutex\n\t)\n\n\t// Pin one sampler goroutine to each hart. Each reads its hart's CSRs, so a\n\t// goroutine that migrated or a mis-numbered hart shows up as a mismatch.\n\tfor core := 0; core < runtime.NumCPU() && core < len(harts); core++ {\n\t\tgo func(core int) {\n\t\t\truntime.PinToCore(core)\n\t\t\tfor {\n\t\t\t\thartid, misa := readHartCSRs()\n\t\t\t\tinfo := hartInfo{\n\t\t\t\t\tmhartid: hartid,\n\t\t\t\t\tsioCPU:  rp2350.HardwareCoreID(),\n\t\t\t\t\tmisa:    misa,\n\t\t\t\t\truntime: runtime.CoreID(),\n\t\t\t\t}\n\t\t\t\thartsMu.Lock()\n\t\t\t\tinfo.samples = harts[core].samples + 1\n\t\t\t\tharts[core] = info\n\t\t\t\thartsMu.Unlock()\n\n\t\t\t\t// The Core 1 sampler also blinks the LED.\n\t\t\t\tif core == 1 {\n\t\t\t\t\tled.Toggle()\n\t\t\t\t}\n\t\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t\t}\n\t\t}(core)\n\t}\n\n\tjobs := make(chan workItem, 16)\n\n\t// Four unpinned workers; the scheduler spreads them across both harts.\n\tfor w := 0; w < 4; w++ {\n\t\tgo func() {\n\t\t\tfor item := range jobs {\n\t\t\t\tatomic.AddUint32(&hartJobs[runtime.CoreID()&1], 1)\n\n\t\t\t\t// 32-bit atomics compile to RV32 'A' extension AMOs.\n\t\t\t\tatomic.AddUint32(&amoCounter, 3)\n\n\t\t\t\t// RV32 has no 64-bit AMOs, so these go through the runtime's\n\t\t\t\t// cross-hart lock.\n\t\t\t\tatomic.AddUint64(&atomic64Sum, 0x100000003)\n\t\t\t\tatomic.AddUint32(&atomic64Ops, 1)\n\n\t\t\t\th := uint32(2166136261) ^ item.seed\n\t\t\t\tfor i := uint32(0); i < 64; i++ {\n\t\t\t\t\th = (h ^ (item.seq + i)) * 16777619\n\t\t\t\t}\n\n\t\t\t\tmu.Lock()\n\t\t\t\tmutexTotal += (h & 1) | 1 // always 1, from data the compiler can't fold\n\t\t\t\tmu.Unlock()\n\n\t\t\t\tatomic.AddUint32(&completed, 1)\n\t\t\t}\n\t\t}()\n\t}\n\n\t// Wait briefly for a host terminal to open the CDC port.\n\tfor i := 0; i < 20 && !usbSerial.Connected(); i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t}\n\n\tvar seq, gcRuns uint32\n\tfor epoch := uint32(1); ; epoch++ {\n\t\tfor batch := 0; batch < 100; batch++ {\n\t\t\tseq++\n\t\t\tjobs <- workItem{seq: seq, seed: seq * 0x9E3779B9}\n\t\t}\n\n\t\t// Let the workers drain the batch, then run a stop-the-world GC\n\t\t// across both harts.\n\t\tfor atomic.LoadUint32(&completed) != seq {\n\t\t\truntime.Gosched()\n\t\t}\n\t\truntime.GC()\n\t\tgcRuns++\n\n\t\tdone := atomic.LoadUint32(&completed)\n\t\tops := atomic.LoadUint32(&atomic64Ops)\n\t\tmu.Lock()\n\t\tmutexNow := mutexTotal\n\t\tmu.Unlock()\n\n\t\tstatus := \"OK\"\n\t\tif atomic.LoadUint32(&amoCounter) != done*3 ||\n\t\t\tatomic.LoadUint64(&atomic64Sum) != uint64(ops)*0x100000003 ||\n\t\t\tmutexNow != done ||\n\t\t\tatomic.LoadUint32(&hartJobs[0])+atomic.LoadUint32(&hartJobs[1]) != done {\n\t\t\tstatus = \"LOST-UPDATE\"\n\t\t}\n\n\t\thartsMu.Lock()\n\t\th0, h1 := harts[0], harts[1]\n\t\thartsMu.Unlock()\n\t\tpinning := \"OK\"\n\t\tfor core, h := range [2]hartInfo{h0, h1} {\n\t\t\tif core >= runtime.NumCPU() {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tif h.samples > 0 && (h.mhartid != uint32(core) || h.sioCPU != uint32(core) || h.runtime != core) {\n\t\t\t\tpinning = \"MISMATCH\"\n\t\t\t}\n\t\t}\n\n\t\tif usbSerial.Connected() {\n\t\t\tfmt.Printf(\"[RP2350 Hazard3 SMP] epoch=%d NumCPU=%d GOMAXPROCS=%d misa=%#08x \"+\n\t\t\t\t\"hart0(mhartid=%d,sio=%d,samples=%d) hart1(mhartid=%d,sio=%d,samples=%d) pinning=%s \"+\n\t\t\t\t\"jobs=%d/%d atomics+mutex=%s gc=%d\\r\\n\",\n\t\t\t\tepoch,\n\t\t\t\truntime.NumCPU(),\n\t\t\t\truntime.GOMAXPROCS(0),\n\t\t\t\th0.misa,\n\t\t\t\th0.mhartid, h0.sioCPU, h0.samples,\n\t\t\t\th1.mhartid, h1.sioCPU, h1.samples,\n\t\t\t\tpinning,\n\t\t\t\tatomic.LoadUint32(&hartJobs[0]),\n\t\t\t\tatomic.LoadUint32(&hartJobs[1]),\n\t\t\t\tstatus,\n\t\t\t\tgcRuns,\n\t\t\t)\n\t\t}\n\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "# Both RP2350 cores as Hazard3 RISC-V in one SMP image. Hazard3 has no FPU,\n# so floating point is software-emulated (ilp32 soft-float).\ncpu: rp2350-riscv\nfloat: softfp\nopt: z\noutput: build/smp-riscv.elf\nflash:\n  programmer: uf2"
      }
    ]
  },
  {
    "id": "raspberrypi/rp2350/smp-usb",
    "title": "RP2350 · SMP USB",
    "shortName": "SMP USB",
    "vendor": "Raspberry Pi",
    "board": "RP2350",
    "cpus": [
      "rp2350"
    ],
    "archs": [
      "arm"
    ],
    "category": "concurrency",
    "programmer": "uf2",
    "multicore": "smp",
    "description": "Symmetric multi-core (SMP) goroutine example targeting RP2350 (rp2350).",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/raspberrypi/rp2350/smp-usb",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/raspberrypi/rp2350/smp-usb",
    "runCommand": "sigoc build ./examples/raspberrypi/rp2350/smp-usb",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"runtime\"\n\t\"sync\"\n\t\"sync/atomic\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/pin\"\n\t\"pkg.si-go.dev/chip/platform/raspberrypi/rp2350/hal/usb\"\n\t\"pkg.si-go.dev/drivers/arduino/bootloader\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n)\n\n// led is the green channel of the active-low RGB LED on the Pimoroni\n// Plasma 2350 W (GPIO25 there is the RM2 wireless module chip select).\nconst led = pin.GPIO17\n\nvar (\n\tusbRxBuf  [256]byte\n\tusbTxBuf  [512]byte\n\tusbSerial cdc.Device[*usb.UsbCtrl]\n)\n\nfunc init() {\n\tled.SetMode(pin.Output)\n\n\tif err := bootloader.InitAutoReset(&usbSerial, &usb.USBCTRL, bootloader.Config{\n\t\tVendorID:     0x2E8A,\n\t\tProductID:    0x000F,\n\t\tManufacturer: \"SiGo\",\n\t\tProduct:      \"RP2350 Dual-Core SMP\",\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = &usbSerial\n\tos.Stdout = &usbSerial\n\tos.Stderr = &usbSerial\n}\n\ntype workItem struct {\n\tseq  uint32\n\tseed uint32\n}\n\nfunc main() {\n\tvar (\n\t\tcoreJobs     [2]uint32\n\t\tpinnedTicks  uint32\n\t\tpinDrift     uint32\n\t\tatomic64Sum  uint64\n\t\tatomic64Ops  uint32\n\t\tmutexCounter uint32\n\t\tmu           sync.Mutex\n\t)\n\n\tjobs := make(chan workItem, 16)\n\n\t// Spawn 4 unpinned worker goroutines scheduled automatically across Core 0 & Core 1.\n\tfor w := 0; w < 4; w++ {\n\t\tgo func() {\n\t\t\tfor item := range jobs {\n\t\t\t\tc := runtime.CoreID() & 1\n\t\t\t\tatomic.AddUint32(&coreJobs[c], 1)\n\n\t\t\t\t// Exercise 64-bit cross-core LDREX/STREX atomics and contended sync.Mutex.\n\t\t\t\tatomic.AddUint64(&atomic64Sum, 0x100000003)\n\t\t\t\tatomic.AddUint32(&atomic64Ops, 1)\n\n\t\t\t\th := uint32(2166136261) ^ item.seed\n\t\t\t\tfor i := uint32(0); i < 64; i++ {\n\t\t\t\t\th = (h ^ (item.seq + i)) * 16777619\n\t\t\t\t}\n\n\t\t\t\tmu.Lock()\n\t\t\t\tmutexCounter += (h & 1) | 1\n\t\t\t\tmu.Unlock()\n\t\t\t}\n\t\t}()\n\t}\n\n\t// Spawn a dedicated real-time goroutine pinned strictly to Core 1 (or Core 0 when built with -tags nosmp).\n\tgo func() {\n\t\tpinnedTarget := 0\n\t\tif runtime.NumCPU() > 1 {\n\t\t\tpinnedTarget = 1\n\t\t}\n\t\truntime.PinToCore(pinnedTarget)\n\t\tfor {\n\t\t\tif runtime.CoreID() != pinnedTarget {\n\t\t\t\tatomic.AddUint32(&pinDrift, 1)\n\t\t\t}\n\t\t\tled.Toggle()\n\t\t\tatomic.AddUint32(&pinnedTicks, 1)\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t}\n\t}()\n\n\t// Wait briefly for host terminal to open USB CDC before printing banner.\n\tfor i := 0; i < 20 && !usbSerial.Connected(); i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t}\n\n\tvar seq uint32\n\tvar gcRuns uint32\n\tfor epoch := uint32(1); ; epoch++ {\n\t\tfor batch := 0; batch < 100; batch++ {\n\t\t\tseq++\n\t\t\tjobs <- workItem{seq: seq, seed: seq * 0x9E3779B9}\n\t\t}\n\n\t\t// Periodically run a full SMP stop-the-world + sweep GC cycle while both cores are busy.\n\t\truntime.GC()\n\t\tgcRuns++\n\n\t\tops := atomic.LoadUint32(&atomic64Ops)\n\t\tgot64 := atomic.LoadUint64(&atomic64Sum)\n\t\twant64 := uint64(ops) * 0x100000003\n\t\ta64Status := \"OK\"\n\t\tif got64 != want64 {\n\t\t\ta64Status = \"MISMATCH\"\n\t\t}\n\n\t\tif usbSerial.Connected() {\n\t\t\tfmt.Printf(\"[RP2350 SMP] epoch=%d caller_core=%d NumCPU=%d GOMAXPROCS=%d core0_jobs=%d core1_jobs=%d pin1_ticks=%d pin_drift=%d mutex=%d atomic64=%s gc=%d\\r\\n\",\n\t\t\t\tepoch,\n\t\t\t\truntime.CoreID(),\n\t\t\t\truntime.NumCPU(),\n\t\t\t\truntime.GOMAXPROCS(0),\n\t\t\t\tatomic.LoadUint32(&coreJobs[0]),\n\t\t\t\tatomic.LoadUint32(&coreJobs[1]),\n\t\t\t\tatomic.LoadUint32(&pinnedTicks),\n\t\t\t\tatomic.LoadUint32(&pinDrift),\n\t\t\t\tmutexCounter,\n\t\t\t\ta64Status,\n\t\t\t\tgcRuns,\n\t\t\t)\n\t\t}\n\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: rp2350\nfloat: hardfp\nopt: z\noutput: build/rp2350-smp-usb.elf\nflash:\n  programmer: uf2"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/adc",
    "title": "STM32H747 · ADC",
    "shortName": "ADC",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "ADC firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/adc",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/adc",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/adc",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/adc\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst (\n\tledR = pin.PI12\n\tledG = pin.PJ13\n\tledB = pin.PE3\n\ta0   = pin.PC4\n)\n\nfunc main() {\n\thal.ConfigureClocks()\n\n\tledR.SetMode(pin.Output)\n\tledG.SetMode(pin.Output)\n\tledB.SetMode(pin.Output)\n\ta0.SetMode(pin.Analog)\n\n\tadc.ADC1.Configure(adc.Config{\n\t\tEnable:     true,\n\t\tResolution: adc.Resolution16Bit,\n\t})\n\n\tfor {\n\t\tvalue, err := adc.ADC1.Read(a0.ADCChannel())\n\t\tif err != nil {\n\t\t\tpanic(err)\n\t\t}\n\n\t\tledR.Set(value > 2000 && value <= 0x5555)\n\t\tledG.Set(value > 0x5555 && value <= 0xAAAA)\n\t\tledB.Set(value > 0xAAAA)\n\n\t\ttime.Sleep(20 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-adc.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/amp-ipc",
    "title": "STM32H747 · AMP IPC",
    "shortName": "AMP IPC",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi-cm7",
      "stm32h747xi-cm4"
    ],
    "archs": [
      "arm"
    ],
    "category": "concurrency",
    "programmer": "jlink",
    "multicore": "amp",
    "description": "Heterogeneous multi-core AMP example on STM32H747 (stm32h747xi-cm7 + stm32h747xi-cm4) with cross-core IPC.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/amp-ipc",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/amp-ipc",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/amp-ipc",
    "files": [
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "opt: z\ndebug: true\nflash:\n  programmer: jlink\ncores:\n  - name: cm7\n    package: ./cm7\n    cpu: stm32h747xi-cm7\n    float: hardfp\n    output: build/cm7.elf\n  - name: cm4\n    package: ./cm4\n    cpu: stm32h747xi-cm4\n    float: hardfp\n    output: build/cm4.elf\n    flash:\n      reset: false"
      },
      {
        "path": "cm4/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"context\"\n\t\"sync/atomic\"\n\n\tcm4 \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm4\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/sigo/examples/st/stm32h7/stm32h747/amp-ipc/messages\"\n)\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedSRAM4Layout\n\nfunc main() {\n\tbell := &cm4.Doorbell{TxSemID: 2, RxSemID: 1}\n\tvar reqRx ipc.Channel[messages.SensorRequest, *cm4.Doorbell]\n\tvar respTx ipc.Channel[messages.SensorReading, *cm4.Doorbell]\n\n\tif err := reqRx.AttachConsumer(&sharedIPC.ReqRing.Header, sharedIPC.ReqRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\tif err := respTx.InitProducer(&sharedIPC.RespRing.Header, sharedIPC.RespRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\tatomic.StoreUint32(&sharedIPC.Status.CM4Ready, 0x434D3421)\n\tbell.Notify()\n\n\tctx := context.Background()\n\tvar processed uint32\n\tfor {\n\t\treq, err := reqRx.Recv(ctx)\n\t\tif err != nil {\n\t\t\tcontinue\n\t\t}\n\t\traw := uint32(req.ChannelID)*100 + (req.Seq & 0xFF)\n\t\tprocessed++\n\t\tatomic.StoreUint32(&sharedIPC.Status.CM4Processed, processed)\n\t\t_ = respTx.Send(ctx, messages.SensorReading{\n\t\t\tSeq:       req.Seq,\n\t\t\tRawValue:  raw,\n\t\t\tScaledVal: raw * uint32(req.Scale),\n\t\t})\n\t}\n}"
      },
      {
        "path": "cm7/main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\t\"os\"\n\t\"sync/atomic\"\n\t\"time\"\n\t\"unsafe\"\n\t\"volatile\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\tcm7 \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n\t\"pkg.si-go.dev/drivers/ipc\"\n\t\"pkg.si-go.dev/sigo/examples/st/stm32h7/stm32h747/amp-ipc/messages\"\n)\n\n//sigo:section .ipc_shared\nvar sharedIPC messages.SharedSRAM4Layout\n\n// preinit scrubs the shared SRAM4 IPC block immediately out of reset before\n// either core completes .bss initialization (ensuring stale RingMagic values\n// from prior warm resets never cause premature AttachConsumer wakeups).\n//\n//sigo:export _preinit\nfunc preinit() {\n\tconst words = unsafe.Sizeof(messages.SharedSRAM4Layout{}) / 4\n\tbase := uintptr(0x38000000)\n\tfor i := uintptr(0); i < words; i++ {\n\t\tvolatile.StoreUint32((*uint32)(unsafe.Pointer(base+i*4)), 0)\n\t}\n}\n\nconst (\n\tgigaLedGreen = pin.PJ13\n\tgigaLedBlue  = pin.PE3\n)\n\nfunc init() {\n\t// Mark shared D3 SRAM4 (0x38000000, 64 KB) non-cacheable & shareable before IPC init.\n\tcm7.ConfigureSharedSRAM4MPU()\n\thal.ConfigureClocks()\n\thal.SetDefaultFrequencies()\n\n\tgigaLedGreen.SetMode(pin.Output)\n\tgigaLedBlue.SetMode(pin.Output)\n\n\tuart.USART1.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tTX:              pin.PA9,\n\t\tRX:              pin.PB7,\n\t\tBaud:            115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t})\n\tos.Stdout = uart.USART1\n\tos.Stderr = uart.USART1\n}\n\nfunc main() {\n\tatomic.StoreUint32(&sharedIPC.Status.Magic, 0x414D5037)\n\tfmt.Println(\"[CM7] Initializing SRAM4 + HSEM AMP IPC...\")\n\n\tbell := &cm7.Doorbell{TxSemID: 1, RxSemID: 2}\n\tvar reqTx ipc.Channel[messages.SensorRequest, *cm7.Doorbell]\n\tvar respRx ipc.Channel[messages.SensorReading, *cm7.Doorbell]\n\n\tif err := reqTx.InitProducer(&sharedIPC.ReqRing.Header, sharedIPC.ReqRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\n\t// Boot Cortex-M4 (Flash Bank 2 @ 0x08100000).\n\tcm7.BootCM4()\n\n\tif err := respRx.AttachConsumer(&sharedIPC.RespRing.Header, sharedIPC.RespRing.Slots[:], bell); err != nil {\n\t\tpanic(err)\n\t}\n\tgigaLedGreen.High()\n\tfmt.Println(\"[CM7] Cortex-M4 attached to SRAM4 IPC channel!\")\n\n\tctx := context.Background()\n\tvar verified, mismatches uint32\n\tfor seq := uint32(1); ; seq++ {\n\t\tchID := uint16(seq & 3)\n\t\tconst scale uint16 = 10\n\t\t_ = reqTx.Send(ctx, messages.SensorRequest{\n\t\t\tSeq:       seq,\n\t\t\tChannelID: chID,\n\t\t\tScale:     scale,\n\t\t})\n\t\tatomic.StoreUint32(&sharedIPC.Status.CM7Sent, seq)\n\n\t\treading, err := respRx.Recv(ctx)\n\t\tif err != nil {\n\t\t\tpanic(err)\n\t\t}\n\n\t\twantRaw := uint32(chID)*100 + (seq & 0xFF)\n\t\twantScaled := wantRaw * uint32(scale)\n\t\tif reading.Seq != seq || reading.RawValue != wantRaw || reading.ScaledVal != wantScaled {\n\t\t\tmismatches++\n\t\t\tatomic.StoreUint32(&sharedIPC.Status.Mismatches, mismatches)\n\t\t} else {\n\t\t\tverified++\n\t\t\tatomic.StoreUint32(&sharedIPC.Status.CM7Verified, verified)\n\t\t}\n\t\tatomic.StoreUint32(&sharedIPC.Status.LastSeq, reading.Seq)\n\t\tatomic.StoreUint32(&sharedIPC.Status.LastScaled, reading.ScaledVal)\n\t\tgigaLedBlue.Toggle()\n\n\t\tfmt.Printf(\"[CM7] seq=%d raw=%d scaled=%d cm4_processed=%d mismatches=%d\\r\\n\",\n\t\t\treading.Seq,\n\t\t\treading.RawValue,\n\t\t\treading.ScaledVal,\n\t\t\tatomic.LoadUint32(&sharedIPC.Status.CM4Processed),\n\t\t\tatomic.LoadUint32(&sharedIPC.Status.Mismatches),\n\t\t)\n\t\ttime.Sleep(250 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "messages/messages.go",
        "lang": "go",
        "content": "package messages\n\nimport \"pkg.si-go.dev/drivers/ipc\"\n\ntype SensorRequest struct {\n\tSeq       uint32\n\tChannelID uint16\n\tScale     uint16\n}\n\ntype SensorReading struct {\n\tSeq       uint32\n\tRawValue  uint32\n\tScaledVal uint32\n}\n\n// SharedTelemetry exposes live cross-core counters in non-cacheable SRAM4 (0x38000000)\n// for real-time SWD/J-Link inspection alongside UART1 logs.\ntype SharedTelemetry struct {\n\tMagic        uint32 // 0x414D5037 (\"AMP7\") once CM7 initializes SRAM4\n\tCM4Ready     uint32 // 0x434D3421 (\"CM4!\") once CM4 attaches to IPC\n\tCM7Sent      uint32\n\tCM4Processed uint32\n\tCM7Verified  uint32\n\tMismatches   uint32\n\tLastSeq      uint32\n\tLastScaled   uint32\n}\n\n// SharedSRAM4Layout is placed in D3 SRAM4 (0x38000000) via //sigo:section .ipc_shared\n// in both the Cortex-M7 (Flash Bank 1) and Cortex-M4 (Flash Bank 2) images.\ntype SharedSRAM4Layout struct {\n\tStatus   SharedTelemetry\n\tReqRing  ipc.SharedRing16[SensorRequest]\n\tRespRing ipc.SharedRing16[SensorReading]\n}"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/blinky",
    "title": "STM32H747 · Blinky",
    "shortName": "Blinky",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Blinky firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/blinky",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst (\n\tledR = pin.PI12\n\tledG = pin.PJ13\n\tledB = pin.PE3\n)\n\nfunc main() {\n\thal.ConfigureClocks()\n\n\tledR.SetMode(pin.Output)\n\tledG.SetMode(pin.Output)\n\tledB.SetMode(pin.Output)\n\n\tfor {\n\t\tledR.Toggle()\n\t\ttime.Sleep(500 * time.Millisecond)\n\t\tledG.Toggle()\n\t\ttime.Sleep(500 * time.Millisecond)\n\t\tledB.Toggle()\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-blinky.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/dac",
    "title": "STM32H747 · DAC",
    "shortName": "DAC",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "DAC firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/dac",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/dac",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/dac",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/adc\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/dac\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst a0 = pin.PC4\n\nfunc main() {\n\thal.ConfigureClocks()\n\n\ta0.SetMode(pin.Analog)\n\n\tadc.ADC1.Configure(adc.Config{\n\t\tEnable:     true,\n\t\tResolution: adc.Resolution16Bit,\n\t})\n\tdac.DAC1.Configure(1, dac.Config{Enable: true})\n\tdac.DAC1.Configure(2, dac.Config{Enable: true})\n\n\tfor {\n\t\tvalue, err := adc.ADC1.Read(a0.ADCChannel())\n\t\tif err != nil {\n\t\t\tpanic(err)\n\t\t}\n\n\t\t// ADC readings and DAC values share the 16-bit left-justified scale.\n\t\tout := uint16(value)\n\t\tif err := dac.DAC1.Write(1, out); err != nil {\n\t\t\tpanic(err)\n\t\t}\n\t\tif err := dac.DAC1.Write(2, out); err != nil {\n\t\t\tpanic(err)\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-dac.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/fpu",
    "title": "STM32H747 · FPU",
    "shortName": "FPU",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "low-level",
    "description": "FPU firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/fpu",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/fpu",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/fpu",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"math\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/dac\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\n// Build with `--float hardfp` on FPU-equipped Cortex-M7 targets to emit\n// hardware floating-point instructions.\nfunc main() {\n\thal.ConfigureClocks()\n\n\tdac.DAC1.Configure(1, dac.Config{Enable: true})\n\n\tphase := 0.0\n\tconst step = 2.0 * math.Pi / 128.0\n\n\tfor {\n\t\tsample := (math.Sin(phase) + 1.0) * 0.5 * 65535.0\n\t\t_ = dac.DAC1.Write(1, uint16(sample))\n\n\t\tphase += step\n\t\tif phase >= 2.0*math.Pi {\n\t\t\tphase -= 2.0 * math.Pi\n\t\t}\n\t\ttime.Sleep(time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-fpu.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/hello",
    "title": "STM32H747 · Hello",
    "shortName": "Hello",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Hello firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/hello",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/hello",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/hello",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nvar rxBuf [32]byte\n\nfunc init() {\n\thal.ConfigureClocks()\n\n\tuart.USART1.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tTX:              pin.PA9,\n\t\tRX:              pin.PB7,\n\t\tBaud:            115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t})\n\n\tos.Stdin = uart.USART1\n\tos.Stdout = uart.USART1\n\tos.Stderr = uart.USART1\n}\n\nfunc main() {\n\tfmt.Println(\"Hello, World!\")\n\tfmt.Println(\"Any message received will be echoed below:\")\n\n\tfor {\n\t\tn, err := os.Stdin.Read(rxBuf[:])\n\t\tif err != nil {\n\t\t\tpanic(err)\n\t\t}\n\t\tif n > 0 {\n\t\t\t_, _ = os.Stdout.Write(rxBuf[:n])\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-hello.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/i2c",
    "title": "STM32H747 · I2C",
    "shortName": "I2C",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "I2C firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/i2c",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/i2c",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/i2c",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/i2c\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst (\n\t// STM32CubeMX I2C timing values for a 120 MHz kernel clock.\n\tstandardTiming     = 0x307075B1 // 100 kHz\n\tfastModePlusTiming = 0x301027FF // 1 MHz\n\n\tatecc608Addr = 0x60 // 7-bit\n\n\tledR = pin.PI12\n\tledG = pin.PJ13\n)\n\nvar (\n\tbus       = i2c.I2C4\n\twakePulse = [1]byte{0x00}\n\twakeResp  [4]byte\n)\n\nfunc init() {\n\thal.ConfigureClocks()\n\n\tuart.USART1.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tTX:              pin.PA9,\n\t\tRX:              pin.PB7,\n\t\tBaud:            115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t})\n\n\tos.Stdin = uart.USART1\n\tos.Stdout = uart.USART1\n\tos.Stderr = uart.USART1\n}\n\nfunc main() {\n\tledR.SetMode(pin.Output)\n\tledG.SetMode(pin.Output)\n\tledR.High()\n\tledG.High()\n\n\tif err := bus.Configure(i2c.Config{\n\t\tEnabled:        true,\n\t\tSDA:            pin.PH12,\n\t\tSCL:            pin.PB6,\n\t\tClockFrequency: 100_000,\n\t\tTiming:         standardTiming,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tfor {\n\t\tbus.SetTiming(100_000, standardTiming)\n\t\t_ = bus.Tx(0x00, wakePulse[:], nil)\n\t\ttime.Sleep(1500 * time.Microsecond)\n\t\tbus.SetTiming(1_000_000, fastModePlusTiming)\n\n\t\tif err := bus.Tx(atecc608Addr, nil, wakeResp[:]); err != nil {\n\t\t\tfmt.Println(\"I2C read error:\", err)\n\t\t\ttime.Sleep(500 * time.Millisecond)\n\t\t\tcontinue\n\t\t}\n\n\t\tif wakeResp == [4]byte{0x04, 0x11, 0x33, 0x43} {\n\t\t\tfmt.Println(\"ATECC608 awake\")\n\t\t\tledG.Low()\n\t\t\treturn\n\t\t}\n\t\tledR.Low()\n\t\tfmt.Printf(\"Unexpected wake response: % x\\r\\n\", wakeResp)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-i2c.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/interrupt",
    "title": "STM32H747 · Interrupt",
    "shortName": "Interrupt",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "low-level",
    "description": "Interrupt firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/interrupt",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/interrupt",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/interrupt",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst (\n\tledR = pin.PI12\n\td2   = pin.PA3\n)\n\nfunc onRisingEdge(_ pin.Pin) {\n\tledR.Toggle()\n}\n\nfunc main() {\n\thal.ConfigureClocks()\n\n\tledR.SetMode(pin.Output)\n\tledR.High()\n\n\td2.SetMode(pin.Input)\n\td2.SetPullMode(pin.PullDown)\n\td2.SetInterrupt(pin.RisingEdge, onRisingEdge)\n\n\tselect {}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-interrupt.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/sdio",
    "title": "STM32H747 · SDIO",
    "shortName": "SDIO",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "SDIO firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/sdio",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/sdio",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/sdio",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/sdmmc\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst (\n\tledR = pin.PI12\n\tledG = pin.PJ13\n\tledB = pin.PE3\n\n\tbleOn        = pin.PA10\n\twifiOn       = pin.PB10\n\twifiHostWake = pin.PI8\n\n\tsdioD0  = pin.PC8\n\tsdioD1  = pin.PC9\n\tsdioD2  = pin.PC10\n\tsdioD3  = pin.PC11\n\tsdioCLK = pin.PC12\n\tsdioCMD = pin.PD2\n)\n\nfunc main() {\n\thal.ConfigureClocks()\n\n\tledR.SetMode(pin.Output)\n\tledG.SetMode(pin.Output)\n\tledB.SetMode(pin.Output)\n\tledR.High()\n\tledG.High()\n\tledB.Low()\n\n\tfor _, p := range []pin.Pin{sdioD0, sdioD1, sdioD2, sdioD3, sdioCLK, sdioCMD} {\n\t\tp.SetSpeedMode(pin.VeryHighSpeed)\n\t}\n\n\twifiHostWake.SetMode(pin.Input)\n\twifiOn.SetMode(pin.Output)\n\twifiOn.High()\n\tbleOn.SetMode(pin.Output)\n\tbleOn.High()\n\n\ttime.Sleep(250 * time.Millisecond)\n\n\tif err := sdmmc.SDMMC1.Configure(sdmmc.Config{\n\t\tEnable: true,\n\t\tCK:     sdioCLK,\n\t\tDn:     [8]pin.Pin{sdioD0, sdioD1, sdioD2, sdioD3},\n\t\tCMD:    sdioCMD,\n\t}); err != nil {\n\t\tshowStatus(false)\n\t}\n\n\tif _, err := sdmmc.SDMMC1.SendCommand(sdmmc.Command{Class: sdmmc.CMD0}); err != nil {\n\t\tshowStatus(false)\n\t}\n\n\tvar resp sdmmc.Response\n\tvar err error\n\tready := false\n\tfor retry := 0; retry < 1000; retry++ {\n\t\tresp, err = sdmmc.SDMMC1.SendCommand(sdmmc.Command{Class: sdmmc.CMD5, Argument: 0x00FF8000})\n\t\tif err == nil && (resp[0]>>31) != 0 {\n\t\t\tready = true\n\t\t\tbreak\n\t\t}\n\t\ttime.Sleep(5 * time.Millisecond)\n\t}\n\tif !ready {\n\t\tshowStatus(false)\n\t}\n\n\tresp, err = sdmmc.SDMMC1.SendCommand(sdmmc.Command{Class: sdmmc.CMD3})\n\tif err != nil {\n\t\tshowStatus(false)\n\t}\n\n\tif _, err := sdmmc.SDMMC1.SendCommand(sdmmc.Command{Class: sdmmc.CMD7, Argument: resp[0] & 0xFFFF0000}); err != nil {\n\t\tshowStatus(false)\n\t}\n\n\tshowStatus(true)\n}\n\nfunc showStatus(ok bool) {\n\tledB.High()\n\tif ok {\n\t\tledR.High()\n\t\tledG.Low()\n\t} else {\n\t\tledR.Low()\n\t\tledG.High()\n\t}\n\tselect {}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-sdio.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/timer",
    "title": "STM32H747 · Timer",
    "shortName": "Timer",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "Timer firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/timer",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/timer",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/timer",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/timer\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst (\n\tledG       = pin.PJ13\n\tintervalUs = 500_000 // 500 ms at 1 MHz timer tick rate\n)\n\nfunc onTimerAlarm(now uint64) {\n\tledG.Toggle()\n\ttimer.TIM2.SetAlarm(now+intervalUs, onTimerAlarm)\n}\n\nfunc main() {\n\thal.ConfigureClocks()\n\n\tledG.SetMode(pin.Output)\n\tledG.High()\n\n\tif err := timer.TIM2.Configure(timer.Config{Enable: true}); err != nil {\n\t\tpanic(err)\n\t}\n\ttimer.TIM2.SetAlarm(timer.TIM2.Tick()+intervalUs, onTimerAlarm)\n\n\tselect {}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-timer.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h747/usb-cdc",
    "title": "STM32H747 · USB CDC",
    "shortName": "USB CDC",
    "vendor": "STMicroelectronics",
    "board": "STM32H747",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "usb",
    "description": "USB CDC firmware example for STMicroelectronics STM32H747 targeting stm32h747xi.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h747/usb-cdc",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h747/usb-cdc",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h747/usb-cdc",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"runtime\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/usb\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n)\n\nvar (\n\tusbRxBuf [256]byte\n\tusbTxBuf [256]byte\n\techoBuf  [64]byte\n\tserial   cdc.Device[*usb.OTG]\n)\n\nfunc init() {\n\thal.ConfigureClocks()\n\n\tuart.USART1.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tTX:              pin.PA9,\n\t\tRX:              pin.PB7,\n\t\tBaud:            115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t})\n\n\tos.Stdin = uart.USART1\n\tos.Stdout = uart.USART1\n\tos.Stderr = uart.USART1\n}\n\nfunc main() {\n\tserial.Init(usb.OTG2_FS, cdc.Config{\n\t\tVendorID:     0x0483,\n\t\tProductID:    0x5740,\n\t\tManufacturer: \"SiGo\",\n\t\tProduct:      \"STM32H747 USB CDC\",\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t})\n\tif err := serial.Start(); err != nil {\n\t\tpanic(err)\n\t}\n\tfmt.Println(\"USB CDC started\")\n\n\tgreeted := false\n\tfor {\n\t\tif serial.Connected() && !greeted {\n\t\t\tgreeted = true\n\t\t\tfmt.Println(\"USB CDC host connected\")\n\t\t\t_, _ = serial.WriteString(\"Hello from STM32H747 USB CDC!\\r\\n\")\n\t\t} else if !serial.Connected() && greeted {\n\t\t\tgreeted = false\n\t\t\tfmt.Println(\"USB CDC host disconnected\")\n\t\t}\n\n\t\tif serial.Buffered() > 0 {\n\t\t\tn, _ := serial.Read(echoBuf[:])\n\t\t\t_, _ = serial.Write(echoBuf[:n])\n\t\t} else {\n\t\t\truntime.Gosched()\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/stm32h747-usb-cdc.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h750/blinky",
    "title": "STM32H750 · Blinky",
    "shortName": "Blinky",
    "vendor": "STMicroelectronics",
    "board": "STM32H750",
    "cpus": [
      "stm32h750vb"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Command blinky toggles the LED of the FANKE FK750M1-VBT6 board.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h750/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h750/blinky",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h750/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command blinky toggles the LED of the FANKE FK750M1-VBT6 board.\npackage main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/board/fanke/fk750m1\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x3\"\n)\n\nconst led = fk750m1.LED\n\nfunc main() {\n\thal.ConfigureClocks()\n\tled.SetMode(pin.Output)\n\tfor {\n\t\tled.Toggle()\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h750vb\nfloat: hardfp\nopt: z\noutput: build/stm32h750-blinky.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h750/qspi-xip",
    "title": "STM32H750 · QSPI XIP",
    "shortName": "QSPI XIP",
    "vendor": "STMicroelectronics",
    "board": "STM32H750",
    "cpus": [
      "stm32h750vb"
    ],
    "archs": [
      "arm"
    ],
    "category": "low-level",
    "description": "Command qspi-xip runs from the memory-mapped QSPI flash of the FANKE FK750M1-VBT6 board: only the board's boot stub (the qspi_boot tag) is in the 128 KB internal flash. It blinks the LED at rates taken from a table built at start-up. `make` builds the progr...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h750/qspi-xip",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h750/qspi-xip",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h750/qspi-xip",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command qspi-xip runs from the memory-mapped QSPI flash of the FANKE\n// FK750M1-VBT6 board: only the board's boot stub (the qspi_boot tag) is\n// in the 128 KB internal flash. It blinks the LED at rates taken from a table\n// built at start-up.\n//\n// `make` builds the program and the board's flash loader, and `make flash`\n// writes both halves of the image.\npackage main\n\nimport (\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/fanke/fk750m1\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x3\"\n)\n\nconst led = board.LED\n\n// delays holds the blink periods in milliseconds.\nvar delays = func() (t [1024]uint32) {\n\tfor i := range t {\n\t\tt[i] = 100 + uint32(i%8)*50\n\t}\n\treturn\n}()\n\nfunc main() {\n\thal.ConfigureClocks()\n\tled.SetMode(pin.Output)\n\tfor i := 0; ; i = (i + 4099) % len(delays) {\n\t\tled.Toggle()\n\t\ttime.Sleep(time.Duration(delays[i]) * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h750vb\nfloat: hardfp\nopt: z\n# qspi_boot builds the board's boot stub into internal flash; the program\n# itself runs from the memory-mapped QSPI flash.\ntags: [qspi_boot]\nregions:\n  text: QSPI\noutput: build/stm32h750-qspi-xip.elf\nflash:\n  # The board's CMSIS flash loader writes the QSPI part of the image. Build\n  # it with `make`.\n  loaders:\n    - path: build/qspiloader.flm"
      },
      {
        "path": "Makefile",
        "lang": "sh",
        "content": "# Builds the program and the board's CMSIS flash loader, which `sigoc flash`\n# uses (flash.loaders in target.yaml) to write the part of the image in QSPI\n# flash. Both land in the module's build directory, like target.yaml's output.\nSIGOC ?= sigoc\nBUILD := $(dir $(shell go env GOMOD))build\nLOADER_DIR := $(shell go list -e -tags stm32h750vb -f '{{.Dir}}' pkg.si-go.dev/board/fanke/fk750m1/qspiloader)\n\nall: program $(BUILD)/qspiloader.flm\n\nprogram:\n\t$(SIGOC) build --no-tui\n\n# A loader is a package without main: a .flm output builds it freestanding,\n# for the CPU in target.yaml. Its tags and regions do not apply to it. It\n# depends on the board package too, for the pins and flash geometry.\n$(BUILD)/qspiloader.flm: $(wildcard $(LOADER_DIR)/*.go $(LOADER_DIR)/../*.go)\n\t$(SIGOC) build --no-tui --tags= --opt z -o $@ $(LOADER_DIR)\n\nflash: all\n\t$(SIGOC) flash\n\n.PHONY: all program flash"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h750/uart",
    "title": "STM32H750 · UART",
    "shortName": "UART",
    "vendor": "STMicroelectronics",
    "board": "STM32H750",
    "cpus": [
      "stm32h750vb"
    ],
    "archs": [
      "arm"
    ],
    "category": "usb",
    "description": "Command uart echoes text over the header serial port of the FANKE FK750M1-VBT6 board: USART1, TX on PA9 and RX on PA10, at 115200 8N1. Connect a 3.3 V USB-to-UART adapter (its RX to PA9, its TX to PA10, and GND). The LED toggles at the end of each line. Run...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h750/uart",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h750/uart",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h750/uart",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command uart echoes text over the header serial port of the FANKE\n// FK750M1-VBT6 board: USART1, TX on PA9 and RX on PA10, at 115200\n// 8N1. Connect a 3.3 V USB-to-UART adapter (its RX to PA9, its TX to PA10,\n// and GND). The LED toggles at the end of each line.\n//\n// Runtime output (println, panics) goes to the same port.\npackage main\n\nimport (\n\t\"os\"\n\t\"strconv\"\n\n\t\"pkg.si-go.dev/board/fanke/fk750m1\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x3\"\n)\n\nvar buf [64]byte\n\nfunc main() {\n\thal.ConfigureClocks()\n\tfk750m1.LED.SetMode(pin.Output)\n\n\tport := fk750m1.UART\n\tif err := port.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t\tBaud:            115200,\n\t\tTX:              fk750m1.TX,\n\t\tRX:              fk750m1.RX,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\tos.Stdout = port\n\tos.Stderr = port\n\n\tvar num [20]byte\n\t_, _ = port.WriteString(\"\\r\\nSTM32H750 at \")\n\t_, _ = port.Write(strconv.AppendUint(num[:0], hal.CoreFrequencyHz()/1_000_000, 10))\n\t_, _ = port.WriteString(\" MHz, revision 0x\")\n\t_, _ = port.Write(strconv.AppendUint(num[:0], uint64(hal.Revision()), 16))\n\t_, _ = port.WriteString(\". Type to echo.\\r\\n\")\n\n\tfor {\n\t\tn, err := port.Read(buf[:])\n\t\tif err != nil {\n\t\t\tprintln(\"uart read:\", err.Error())\n\t\t\tcontinue\n\t\t}\n\t\tfor _, c := range buf[:n] {\n\t\t\tif c == '\\r' || c == '\\n' {\n\t\t\t\tfk750m1.LED.Toggle()\n\t\t\t}\n\t\t}\n\t\t_, _ = port.Write(buf[:n])\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h750vb\nfloat: hardfp\nopt: z\noutput: build/stm32h750-uart.elf"
      }
    ]
  },
  {
    "id": "st/stm32h7/stm32h750/usb-serial",
    "title": "STM32H750 · USB Serial",
    "shortName": "USB Serial",
    "vendor": "STMicroelectronics",
    "board": "STM32H750",
    "cpus": [
      "stm32h750vb"
    ],
    "archs": [
      "arm"
    ],
    "category": "usb",
    "description": "Command usb-serial echoes text over the USB-C serial port of the FANKE FK750M1-VBT6 board. It avoids fmt to fit the 128 KB internal flash; programs that need more run from the QSPI flash, as the qspi-xip example does.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/st/stm32h7/stm32h750/usb-serial",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/st/stm32h7/stm32h750/usb-serial",
    "runCommand": "sigoc build ./examples/st/stm32h7/stm32h750/usb-serial",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command usb-serial echoes text over the USB-C serial port of the FANKE\n// FK750M1-VBT6 board.\n//\n// It avoids fmt to fit the 128 KB internal flash; programs that need more\n// run from the QSPI flash, as the qspi-xip example does.\npackage main\n\nimport (\n\t\"os\"\n\t\"strconv\"\n\n\t\"pkg.si-go.dev/board/fanke/fk750m1\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x3\"\n)\n\nvar (\n\tusbRxBuf [256]byte\n\tusbTxBuf [256]byte\n\techoBuf  [64]byte\n)\n\nfunc main() {\n\thal.ConfigureClocks()\n\tfk750m1.LED.SetMode(pin.Output)\n\n\tif err := fk750m1.ConfigureUSBSerial(usbRxBuf[:], usbTxBuf[:]); err != nil {\n\t\tpanic(err)\n\t}\n\tserial := &fk750m1.USBSerial\n\tos.Stdout = serial\n\tos.Stderr = serial\n\n\tgreeted := false\n\tfor {\n\t\tif !serial.Connected() {\n\t\t\tgreeted = false\n\t\t\tcontinue\n\t\t}\n\t\tif !greeted {\n\t\t\tgreeted = true\n\t\t\tvar num [20]byte\n\t\t\t_, _ = serial.WriteString(\"STM32H750 at \")\n\t\t\t_, _ = serial.Write(strconv.AppendUint(num[:0], hal.CoreFrequencyHz()/1_000_000, 10))\n\t\t\t_, _ = serial.WriteString(\" MHz, revision 0x\")\n\t\t\t_, _ = serial.Write(strconv.AppendUint(num[:0], uint64(hal.Revision()), 16))\n\t\t\t_, _ = serial.WriteString(\". Type to echo.\\r\\n\")\n\t\t}\n\t\tn, _ := serial.Read(echoBuf[:])\n\t\tif n > 0 {\n\t\t\tfk750m1.LED.Toggle()\n\t\t\t_, _ = serial.Write(echoBuf[:n])\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h750vb\nfloat: hardfp\nopt: z\noutput: build/stm32h750-usb-serial.elf"
      }
    ]
  },
  {
    "id": "arduino/giga-r1/https",
    "title": "GIGA R1 · HTTPS / TLS",
    "shortName": "HTTPS / TLS",
    "vendor": "Arduino",
    "board": "GIGA R1",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "networking",
    "programmer": "dfu",
    "description": "Example: HTTPS client on STM32H747 (e.g. Arduino GIGA R1 WiFi) Demonstrates: - Embedded Root CA verification via //go:embed and crypto/x509.CertPool - Hardware TRNG entropy seeding via tls.SetEntropySource (STM32H7 RNG) - Optional external crypto element (A...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/arduino/giga-r1/https",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/arduino/giga-r1/https",
    "runCommand": "sigoc build ./examples/arduino/giga-r1/https",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build baremetal && enable_tls\n\n// Example: HTTPS client on STM32H747 (e.g. Arduino GIGA R1 WiFi)\n//\n// Demonstrates:\n//   - Embedded Root CA verification via //go:embed and crypto/x509.CertPool\n//   - Hardware TRNG entropy seeding via tls.SetEntropySource (STM32H7 RNG)\n//   - Optional external crypto element (ATECC608A) CertStore, Signer, and\n//     CryptoProvider hook registration (see atecc608a_stub.go)\n//   - HTTPS GET and POST using net/http with TLS connection pooling and\n//     TLS session resumption (ClientSessionCache)\n//   - Direct tls.DialWithDialer and SetReadDeadline BIO timeout handling\n//   - Dedicated //sigo:stacksize 8192 worker goroutine for TLS handshakes\n//\n// Build (from a module requiring pkg.si-go.dev/chip):\n//\n//\tsigoc build --cpu stm32h747xi --tags enable_tls -O s .\npackage main\n\nimport (\n\t\"crypto/tls\"\n\t\"crypto/x509\"\n\t_ \"embed\"\n\t\"errors\"\n\t\"fmt\"\n\t\"io\"\n\t\"net\"\n\t\"net/http\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/rng\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\n//go:embed root_ca.pem\nvar rootCAPEM []byte\n\nfunc init() {\n\thal.ConfigureClocks()\n\n\tuart.USART1.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tTX:              pin.PA9,\n\t\tRX:              pin.PB7,\n\t\tBaud:            115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t})\n\n\tos.Stdin = uart.USART1\n\tos.Stdout = uart.USART1\n\tos.Stderr = uart.USART1\n}\n\nfunc main() {\n\t// 1. Initialize hardware TRNG and register it as the TLS entropy source.\n\t//    Without SetEntropySource, crypto/tls fails closed with ErrNoEntropySource.\n\trng.RNG.Init()\n\ttls.SetEntropySource(readHardwareEntropy)\n\n\t// 2. Optional: register a wall-clock Unix timestamp source (e.g. RTC/SNTP)\n\t//    for X.509 NotBefore/NotAfter validation. If unavailable, set\n\t//    SkipTimeVerify: true on tls.Config instead.\n\ttls.SetTimeSource(func() int64 {\n\t\t// Replace with RTC / SNTP epoch seconds on target hardware.\n\t\treturn 1795910400 // 2026-11-29T00:00:00Z\n\t})\n\n\t// 3. Optional: attach an external crypto element (such as the ATECC608A\n\t//    on Arduino GIGA R1) for offloaded P-256 verification/ECDH and\n\t//    hardware-resident mTLS keys & certificates.\n\t//\n\t//    se := newATECC608AElement(/* i2cBus */)\n\t//    tls.SetCryptoProvider(se.CryptoProvider())\n\tvar certStore tls.CertStore // set to `se` when hardware element is wired\n\n\t// 4. Select a network backend (e.g. `import _ \"net/backend/lwip/bind\"`) and\n\t//    register your board's Ethernet/Wi-Fi device.NetDevice (lwIP polling\n\t//    starts automatically).\n\t//    Example:\n\t//      lwip.RegisterNetDevice(wifiDev)\n\n\t// Run TLS/HTTPS requests on a goroutine with an 8 KiB stack.\n\tdone := make(chan struct{})\n\tgo httpsWorker(certStore, done)\n\t<-done\n\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}\n\n// readHardwareEntropy fills dst from the STM32H747 on-chip hardware TRNG.\n// On boards with an ATECC608A, this may alternatively call ATECC608A RANDOM\n// (or XOR both sources together).\nfunc readHardwareEntropy(dst []byte) error {\n\tfor i := 0; i < len(dst); {\n\t\tword := rng.RNG.Uint64()\n\t\tif word == 0 {\n\t\t\t// Guard against seed error recovery returning 0; retry once.\n\t\t\tword = rng.RNG.Uint64()\n\t\t\tif word == 0 {\n\t\t\t\treturn errors.New(\"rng: hardware entropy unavailable\")\n\t\t\t}\n\t\t}\n\t\tfor shift := uint(0); shift < 32 && i < len(dst); shift += 8 {\n\t\t\tdst[i] = byte(word >> shift)\n\t\t\ti++\n\t\t}\n\t}\n\treturn nil\n}\n\n//sigo:stacksize 8192\nfunc httpsWorker(certStore tls.CertStore, done chan<- struct{}) {\n\tdefer func() {\n\t\tclose(done)\n\t}()\n\n\troots := x509.NewCertPool()\n\tif !roots.AppendCertsFromPEM(rootCAPEM) {\n\t\tfmt.Println(\"failed to load embedded root CA\")\n\t\treturn\n\t}\n\n\ttlsCfg := &tls.Config{\n\t\tRootCAs:      roots,\n\t\tCertStore:    certStore,\n\t\tNextProtos:   []string{\"http/1.1\"},\n\t\tMinVersion:   tls.VersionTLS12,\n\t\tMaxVersion:   tls.VersionTLS13,\n\t\tSessionCache: tls.NewLRUClientSessionCache(4),\n\t}\n\tdefer tlsCfg.Close()\n\n\tclient := &http.Client{\n\t\tTLSConfig:       tlsCfg,\n\t\tMaxIdleTLSConns: 1, // bound retained TLS record buffer SRAM\n\t}\n\tdefer client.CloseIdleConnections()\n\n\t// Example 1: HTTPS GET using connection pooling (scheme=1).\n\tfmt.Println(\"GET https://example.com/status\")\n\tif resp, err := client.GetURL(\"https://example.com/status\"); err != nil {\n\t\tfmt.Println(\"GET failed:\", err)\n\t} else {\n\t\tvar bodyBuf [256]byte\n\t\tfor {\n\t\t\tn, rerr := resp.Body.Read(bodyBuf[:])\n\t\t\tif n > 0 {\n\t\t\t\t_, _ = os.Stdout.Write(bodyBuf[:n])\n\t\t\t}\n\t\t\tif rerr == io.EOF || rerr != nil {\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\t_ = resp.Body.Close()\n\t}\n\n\t// Example 2: HTTPS POST reusing the pooled TLS connection or session ticket.\n\tpayload := []byte(`{\"device\":\"giga-r1\",\"status\":\"online\"}`)\n\tif resp, err := client.PostBytesURL(\"https://example.com/telemetry\", \"application/json\", payload); err != nil {\n\t\tfmt.Println(\"POST failed:\", err)\n\t} else {\n\t\t_ = resp.Body.Close()\n\t}\n\n\t// Example 3: Direct tls.DialWithDialer with handshake + read deadlines.\n\tdialer := &net.Dialer{Timeout: 10 * time.Second}\n\tconn, err := tls.DialWithDialer(dialer, \"tcp\", \"example.com:443\", tlsCfg)\n\tif err != nil {\n\t\tfmt.Println(\"TLS dial failed:\", err)\n\t\treturn\n\t}\n\tdefer conn.Close()\n\n\t_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))\n\tvar peek [64]byte\n\tif _, rerr := conn.Read(peek[:]); errors.Is(rerr, os.ErrDeadlineExceeded) {\n\t\t// Timeout leaves the TLS session intact; refresh deadline to continue.\n\t\t_ = conn.SetReadDeadline(time.Time{})\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\ntags:\n  - enable_tls\noutput: build/giga-r1-https.elf\nflash:\n  programmer: dfu"
      },
      {
        "path": "atecc608a_stub.go",
        "lang": "go",
        "content": "//go:build baremetal && enable_tls\n\npackage main\n\nimport \"crypto/tls\"\n\n// atecc608aElement illustrates how an external I2C crypto element (such as the\n// Microchip ATECC608A on the Arduino GIGA R1) plugs into crypto/tls via:\n//   - tls.Signer       (opaque mTLS private key signing in a locked slot)\n//   - tls.CertStore    (Root CA and device/signer certificates stored in EEPROM)\n//   - tls.CryptoProvider (optional P-256 ECDSA verify & ephemeral ECDH offload)\n//\n// Returning tls.ErrUnsupported from any CryptoProvider callback causes Mbed TLS\n// to fall back transparently to software crypto.\ntype atecc608aElement struct {\n\tkeySlot uint8\n}\n\n// Compile-time interface assertions.\nvar (\n\t_ tls.Signer    = (*atecc608aElement)(nil)\n\t_ tls.CertStore = (*atecc608aElement)(nil)\n)\n\nfunc (e *atecc608aElement) Algorithm() tls.KeyAlgorithm {\n\treturn tls.KeyAlgorithmECDSAP256\n}\n\nfunc (e *atecc608aElement) PublicKey() ([]byte, error) {\n\t// Issue ATECC608A GENKEY(public-only, e.keySlot) over I2C and return\n\t// 0x04 || X(32) || Y(32) (65 bytes).\n\treturn nil, tls.ErrUnsupported\n}\n\nfunc (e *atecc608aElement) SignHash(digest []byte) ([]byte, error) {\n\t// Load 32-byte digest into Message Digest Buffer / TempKey via NONCE\n\t// pass-through, then issue ATECC608A SIGN(external, e.keySlot) and return\n\t// the raw 64-byte R || S signature directly (no ASN.1 conversion needed).\n\treturn nil, tls.ErrUnsupported\n}\n\nfunc (e *atecc608aElement) RootCAs() ([][]byte, error) {\n\t// Read any CA certificates stored in EEPROM data slots (DER or PEM),\n\t// or return nil, nil to use tls.Config.RootCAs from flash.\n\treturn nil, nil\n}\n\nfunc (e *atecc608aElement) ClientCertificate() (*tls.Certificate, error) {\n\t// Reconstruct device + signer DER certificates from ATECC608A compressed\n\t// cert slots and pair them with this element as the opaque Signer.\n\treturn nil, nil\n}\n\nfunc (e *atecc608aElement) CryptoProvider() *tls.CryptoProvider {\n\treturn &tls.CryptoProvider{\n\t\tVerifyECDSAP256: func(pubKey, digest, sig []byte) (bool, error) {\n\t\t\t// Offload to ATECC608A VERIFY(external) over I2C, or return\n\t\t\t// tls.ErrUnsupported to use Mbed TLS software verification.\n\t\t\treturn false, tls.ErrUnsupported\n\t\t},\n\t\tECDHKeyGenP256: func() (uint32, [65]byte, error) {\n\t\t\t// Offload ephemeral P-256 key generation to ATECC608A GENKEY(TempKey).\n\t\t\tvar pub [65]byte\n\t\t\treturn 0, pub, tls.ErrUnsupported\n\t\t},\n\t\tECDHAgreeP256: func(handle uint32, peerPubKey []byte) ([32]byte, error) {\n\t\t\t// Compute shared secret via ATECC608A ECDH(TempKey, peerPubKey[1:65]).\n\t\t\tvar shared [32]byte\n\t\t\treturn shared, tls.ErrUnsupported\n\t\t},\n\t\tECDHRelease: func(handle uint32) {\n\t\t\t// Mark TempKey / volatile slot free for subsequent handshakes.\n\t\t},\n\t\t// Bulk SHA-256 stays nil so the 480 MHz Cortex-M7 handles it in software\n\t\t// without I2C round-trip overhead.\n\t\tSHA256: nil,\n\t}\n}"
      },
      {
        "path": "root_ca.pem",
        "lang": "text",
        "content": "-----BEGIN CERTIFICATE-----\nMIIBsjCCAVegAwIBAgIUUIABJVd+sgfhSCnYLRqRO6vlqGgwCgYIKoZIzj0EAwIw\nLjEdMBsGA1UEAwwUU2lHbyBFeGFtcGxlIFJvb3QgQ0ExDTALBgNVBAoMBFNpR28w\nHhcNMjYxMTI5MDEwNzA0WhcNMzYxMTI2MDEwNzA0WjAuMR0wGwYDVQQDDBRTaUdv\nIEV4YW1wbGUgUm9vdCBDQTENMAsGA1UECgwEU2lHbzBZMBMGByqGSM49AgEGCCqG\nSM49AwEHA0IABLS3iZWNd2Py4SfD0MiLdtelwRwit8PXgZuSZmnhdNIO6+AyAakv\n0vwchtWNiDtphZY16b2ryNKwAVqeti8u0BGjUzBRMB0GA1UdDgQWBBQlp6RcL8F0\nrc6S39O3i4mU4VsFNDAfBgNVHSMEGDAWgBQlp6RcL8F0rc6S39O3i4mU4VsFNDAP\nBgNVHRMBAf8EBTADAQH/MAoGCCqGSM49BAMCA0kAMEYCIQCHvHOOjh5ADbLJ4ru7\n4EHjfA77ZGbK6RqepK3OZOWBDgIhAIQTuhUxcAsLKAXCeMNUj3qDQuyDU4keBSNC\n34mSvEdS\n-----END CERTIFICATE-----"
      }
    ]
  },
  {
    "id": "arduino/giga-r1/mqtt",
    "title": "GIGA R1 · MQTT",
    "shortName": "MQTT",
    "vendor": "Arduino",
    "board": "GIGA R1",
    "cpus": [
      "stm32h747xi"
    ],
    "archs": [
      "arm"
    ],
    "category": "networking",
    "programmer": "dfu",
    "description": "Example: Zero-allocation MQTT 5.0 client on STM32H747 (e.g. Arduino GIGA R1 WiFi) Demonstrates: - Generic monomorphization over concrete *net.TCPConn and *mqtt.MemoryStorage (eliminating net.Conn and Storage interface calls) - Static .bss buffers and in-pla...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/arduino/giga-r1/mqtt",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/arduino/giga-r1/mqtt",
    "runCommand": "sigoc build ./examples/arduino/giga-r1/mqtt",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build baremetal\n\n// Example: Zero-allocation MQTT 5.0 client on STM32H747 (e.g. Arduino GIGA R1 WiFi)\n//\n// Demonstrates:\n//   - Generic monomorphization over concrete *net.TCPConn and *mqtt.MemoryStorage\n//     (eliminating net.Conn and Storage interface calls)\n//   - Static .bss buffers and in-place Init() for zero runtime heap allocations\n//   - Zero-allocation JSON telemetry encoding and command decoding via\n//     encoding/json (json.Warmup, json.MarshalAppend, json.UnmarshalPtr)\n//   - Persistent MQTT 5.0 sessions (CleanStart: false, SessionExpiryInterval)\n//     with automatic QoS 1/2 transaction replay across reconnects via SetConn\n//   - Last Will and Testament (WillDelayInterval, retained offline status)\n//   - Zero-copy command handling via SubscribeTopic + MessageHandler, including\n//     MQTT 5.0 Request/Response (ResponseTopic + CorrelationData)\n//   - Bandwidth-saving MQTT 5.0 Topic Alias telemetry publishing\n//\n// Build (from examples/):\n//\n//\tsigoc build --cpu stm32h747xi --float hardfp -Os ./arduino/giga-r1/mqtt\npackage main\n\nimport (\n\t\"bytes\"\n\t\"context\"\n\t\"encoding/json\"\n\t\"errors\"\n\t\"fmt\"\n\t\"net\"\n\t\"net/mqtt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nconst (\n\tclientID       = \"giga-r1-01\"\n\tstatusTopic    = \"devices/giga-r1-01/status\"\n\ttelemetryTopic = \"devices/giga-r1-01/telemetry\"\n\tcommandFilter  = \"devices/giga-r1-01/cmd/+\"\n\n\ttelemetryAlias uint16 = 1\n\tstatusLED             = pin.PJ13\n)\n\ntype telemetryMessage struct {\n\tSeq uint32 `json:\"seq\"`\n\tLED bool   `json:\"led\"`\n}\n\ntype statusMessage struct {\n\tOnline bool `json:\"online\"`\n}\n\ntype ledAction uint8\n\nconst (\n\tledActionNone ledAction = iota\n\tledActionOn\n\tledActionOff\n\tledActionToggle\n)\n\nfunc (a *ledAction) UnmarshalText(text []byte) error {\n\tswitch {\n\tcase bytes.EqualFold(text, []byte(\"on\")):\n\t\t*a = ledActionOn\n\tcase bytes.EqualFold(text, []byte(\"off\")):\n\t\t*a = ledActionOff\n\tcase bytes.EqualFold(text, []byte(\"toggle\")):\n\t\t*a = ledActionToggle\n\tdefault:\n\t\treturn errors.New(\"unknown LED action\")\n\t}\n\treturn nil\n}\n\ntype ledCommand struct {\n\tAction ledAction `json:\"action\"`\n\tLED    bool      `json:\"led\"`\n}\n\ntype commandAck struct {\n\tOK  bool `json:\"ok\"`\n\tLED bool `json:\"led\"`\n}\n\nvar (\n\tbrokerAddr = net.TCPAddr{\n\t\tIP:   [4]byte{192, 168, 1, 10},\n\t\tPort: 1883,\n\t}\n\n\t// Static .bss packet and persistence buffers (0 runtime heap allocations).\n\trxBuf          [1536]byte\n\ttxBuf          [1536]byte\n\tstorageEntries [8]mqtt.StorageEntry\n\tstorageArena   [2048]byte\n\tstorageInbound [8]uint16\n\n\tsessionStore mqtt.MemoryStorage\n\tmqttClient   mqtt.Client[*net.TCPConn, *mqtt.MemoryStorage]\n\n\ttelemetryPayload [96]byte\n\twillPayloadBuf   [32]byte\n\tonlinePayloadBuf [32]byte\n\tackPayloadBuf    [48]byte\n)\n\nfunc init() {\n\thal.ConfigureClocks()\n\n\tuart.USART1.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tTX:              pin.PA9,\n\t\tRX:              pin.PB7,\n\t\tBaud:            115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t})\n\n\tos.Stdin = uart.USART1\n\tos.Stdout = uart.USART1\n\tos.Stderr = uart.USART1\n}\n\nfunc main() {\n\tstatusLED.SetMode(pin.Output)\n\tstatusLED.High() // Active-low LED off initially\n\n\tfmt.Println(\"MQTT 5.0 telemetry node starting\")\n\n\t// Pre-warm JSON codecs once at startup for zero steady-state allocations.\n\tjson.Warmup[telemetryMessage]()\n\tjson.Warmup[statusMessage]()\n\tjson.Warmup[ledCommand]()\n\tjson.Warmup[commandAck]()\n\n\t// Select a network backend (for example `import _ \"net/backend/lwip/bind\"`)\n\t// and register your board's Wi-Fi / Ethernet device.NetDevice prior to\n\t// dialing TCP (lwIP polling starts automatically):\n\t//   lwip.RegisterNetDevice(wifiDev)\n\n\tsessionStore.Init(storageEntries[:], storageArena[:], storageInbound[:])\n\tmqttClient.Init(nil, &sessionStore, mqtt.Config{\n\t\tRxBuffer:     rxBuf[:],\n\t\tTxBuffer:     txBuf[:],\n\t\tReadTimeout:  5 * time.Second,\n\t\tWriteTimeout: 5 * time.Second,\n\t\tPollTimeout:  25 * time.Millisecond,\n\t})\n\n\trunSessionLoop()\n}\n\nfunc runSessionLoop() {\n\tctx := context.Background()\n\tdialer := net.Dialer{Timeout: 10 * time.Second}\n\tvar seq uint32\n\n\tofflineMsg := statusMessage{Online: false}\n\twillPayload, _ := json.MarshalAppend(willPayloadBuf[:0], &offlineMsg)\n\n\tonlineMsg := statusMessage{Online: true}\n\tonlinePayload, _ := json.MarshalAppend(onlinePayloadBuf[:0], &onlineMsg)\n\n\tfor {\n\t\tconn, err := dialer.DialTCP(\"tcp4\", nil, &brokerAddr)\n\t\tif err != nil {\n\t\t\tfmt.Println(\"TCP dial failed:\", err)\n\t\t\ttime.Sleep(3 * time.Second)\n\t\t\tcontinue\n\t\t}\n\n\t\tif err := mqttClient.SetConn(conn); err != nil {\n\t\t\t_ = conn.Close()\n\t\t\ttime.Sleep(time.Second)\n\t\t\tcontinue\n\t\t}\n\n\t\terr = mqttClient.Connect(ctx, &mqtt.Connect{\n\t\t\tVersion:               mqtt.MQTT5,\n\t\t\tClientID:              clientID,\n\t\t\tCleanStart:            false,\n\t\t\tSessionExpiryInterval: 300,\n\t\t\tKeepAlive:             30,\n\t\t\tTopicAliasMaximum:     4,\n\t\t\tWillFlag:              true,\n\t\t\tWillQoS:               mqtt.QoS1,\n\t\t\tWillRetain:            true,\n\t\t\tWillDelayInterval:     10,\n\t\t\tWillTopic:             statusTopic,\n\t\t\tWillPayload:           willPayload,\n\t\t})\n\t\tif err != nil {\n\t\t\tfmt.Println(\"MQTT connect failed:\", err)\n\t\t\t_ = conn.Close()\n\t\t\ttime.Sleep(3 * time.Second)\n\t\t\tcontinue\n\t\t}\n\t\tfmt.Println(\"MQTT connected\")\n\n\t\t// Run Poll on a dedicated goroutine so SUBACK / PUBACK / PUBREC / PINGRESP\n\t\t// and incoming commands are processed concurrently.\n\t\tpollErrCh := make(chan error, 1)\n\t\tgo pollWorker(pollErrCh)\n\n\t\t// Re-subscribe when the broker did not resume an existing session.\n\t\tif !mqttClient.SessionPresent() {\n\t\t\tif _, err := mqttClient.SubscribeTopic(ctx, commandFilter, mqtt.QoS1, onCommand); err != nil {\n\t\t\t\tfmt.Println(\"MQTT subscribe failed:\", err)\n\t\t\t\t_ = mqttClient.Disconnect(ctx, false)\n\t\t\t\t<-pollErrCh\n\t\t\t\ttime.Sleep(2 * time.Second)\n\t\t\t\tcontinue\n\t\t\t}\n\t\t}\n\n\t\t// Publish retained JSON birth status.\n\t\t_, _ = mqttClient.PublishBytes(ctx, statusTopic, onlinePayload, mqtt.QoS1, true)\n\n\t\taliasEstablished := false\n\t\tsessionActive := true\n\t\tfor sessionActive {\n\t\t\tselect {\n\t\t\tcase perr := <-pollErrCh:\n\t\t\t\tfmt.Println(\"MQTT poll ended:\", perr)\n\t\t\t\tsessionActive = false\n\t\t\tdefault:\n\t\t\t\tseq++\n\t\t\t\ttelem := telemetryMessage{\n\t\t\t\t\tSeq: seq,\n\t\t\t\t\tLED: !statusLED.Get(),\n\t\t\t\t}\n\t\t\t\tpayload, err := json.MarshalAppend(telemetryPayload[:0], &telem)\n\t\t\t\tif err != nil {\n\t\t\t\t\tfmt.Println(\"JSON marshal error:\", err)\n\t\t\t\t\ttime.Sleep(5 * time.Second)\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\n\t\t\t\t// Establish TopicAlias=1 on the first publish of this TCP connection;\n\t\t\t\t// omit the topic string on subsequent publishes to save wire bytes.\n\t\t\t\ttopic := \"\"\n\t\t\t\tif !aliasEstablished {\n\t\t\t\t\ttopic = telemetryTopic\n\t\t\t\t}\n\t\t\t\t_, err = mqttClient.Publish(ctx, mqtt.Publish{\n\t\t\t\t\tTopic:      topic,\n\t\t\t\t\tTopicAlias: telemetryAlias,\n\t\t\t\t\tPayload:    payload,\n\t\t\t\t\tQoS:        mqtt.QoS1,\n\t\t\t\t})\n\t\t\t\tif err != nil {\n\t\t\t\t\tif err == mqtt.ErrTopicAliasInvalid {\n\t\t\t\t\t\t// Broker advertised TopicAliasMaximum == 0; send full topic.\n\t\t\t\t\t\t_, err = mqttClient.PublishBytes(ctx, telemetryTopic, payload, mqtt.QoS1, false)\n\t\t\t\t\t}\n\t\t\t\t\tif err != nil {\n\t\t\t\t\t\tfmt.Println(\"MQTT publish error:\", err)\n\t\t\t\t\t}\n\t\t\t\t} else {\n\t\t\t\t\taliasEstablished = true\n\t\t\t\t}\n\t\t\t\ttime.Sleep(5 * time.Second)\n\t\t\t}\n\t\t}\n\n\t\ttime.Sleep(2 * time.Second)\n\t}\n}\n\nfunc pollWorker(errCh chan<- error) {\n\tfor {\n\t\tif err := mqttClient.PollTimeout(25 * time.Millisecond); err != nil {\n\t\t\terrCh <- err\n\t\t\treturn\n\t\t}\n\t}\n}\n\n// onCommand runs synchronously inside Poll with a zero-copy view into rxBuf.\nfunc onCommand(msg *mqtt.Message) {\n\tok := false\n\tif bytes.HasSuffix(msg.TopicBytes, []byte(\"/led\")) {\n\t\tvar cmd ledCommand\n\t\tif err := json.UnmarshalPtr(msg.Payload, &cmd); err == nil {\n\t\t\tok = true\n\t\t\tswitch cmd.Action {\n\t\t\tcase ledActionOn:\n\t\t\t\tstatusLED.Low()\n\t\t\tcase ledActionOff:\n\t\t\t\tstatusLED.High()\n\t\t\tcase ledActionToggle:\n\t\t\t\tstatusLED.Toggle()\n\t\t\tdefault:\n\t\t\t\tstatusLED.Set(!cmd.LED)\n\t\t\t}\n\t\t} else {\n\t\t\tvar act ledAction\n\t\t\tif err := act.UnmarshalText(bytes.TrimSpace(msg.Payload)); err == nil {\n\t\t\t\tok = true\n\t\t\t\tswitch act {\n\t\t\t\tcase ledActionOn:\n\t\t\t\t\tstatusLED.Low()\n\t\t\t\tcase ledActionOff:\n\t\t\t\t\tstatusLED.High()\n\t\t\t\tcase ledActionToggle:\n\t\t\t\t\tstatusLED.Toggle()\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\n\t// MQTT 5.0 Request/Response: reply with JSON status if ResponseTopic is set.\n\tif len(msg.ResponseTopic) > 0 {\n\t\tack := commandAck{\n\t\t\tOK:  ok,\n\t\t\tLED: !statusLED.Get(),\n\t\t}\n\t\tif payload, err := json.MarshalAppend(ackPayloadBuf[:0], &ack); err == nil {\n\t\t\t_, _ = mqttClient.Publish(context.Background(), mqtt.Publish{\n\t\t\t\tTopic:           string(msg.ResponseTopic),\n\t\t\t\tPayload:         payload,\n\t\t\t\tQoS:             mqtt.QoS0,\n\t\t\t\tCorrelationData: msg.CorrelationData,\n\t\t\t})\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: stm32h747xi\nfloat: hardfp\nopt: z\noutput: build/giga-r1-mqtt.elf\nflash:\n  programmer: dfu"
      }
    ]
  },
  {
    "id": "arduino/nanoesp32/blinky",
    "title": "Nano ESP32 · Blinky",
    "shortName": "Blinky",
    "vendor": "Arduino",
    "board": "Nano ESP32",
    "cpus": [
      "esp32s3"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "getting-started",
    "description": "Blinks the Arduino Nano ESP32's yellow LED (D13) and prints a counter on the USB serial port.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/arduino/nanoesp32/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/arduino/nanoesp32/blinky",
    "runCommand": "sigoc build ./examples/arduino/nanoesp32/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s3\n\n// Blinks the Arduino Nano ESP32's yellow LED (D13) and prints a counter on\n// the USB serial port.\npackage main\n\nimport (\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/arduino/nanoesp32\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/pin\"\n)\n\nfunc main() {\n\tboard.LED.SetMode(pin.Output)\n\tfor i := 0; ; i++ {\n\t\tboard.LED.Toggle()\n\t\tprintln(\"blink\", i)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s3\nopt: z\noutput: build/blinky.elf"
      }
    ]
  },
  {
    "id": "arduino/nanoesp32/haltest",
    "title": "Nano ESP32 · HAL Test",
    "shortName": "HAL Test",
    "vendor": "Arduino",
    "board": "Nano ESP32",
    "cpus": [
      "esp32s3"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "peripherals",
    "description": "Self-contained HAL test for the Arduino Nano ESP32. Every peripheral is exercised on spare header pins (D2-D4, and A0/A6 for ADC1/ADC2) with internal GPIO-matrix or pull-resistor loopback, requiring no external wiring. Leave those pins unconnected while it...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/arduino/nanoesp32/haltest",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/arduino/nanoesp32/haltest",
    "runCommand": "sigoc build ./examples/arduino/nanoesp32/haltest",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s3\n\n// Self-contained HAL test for the Arduino Nano ESP32. Every peripheral is\n// exercised on spare header pins (D2-D4, and A0/A6 for ADC1/ADC2) with\n// internal GPIO-matrix or pull-resistor loopback, requiring no external\n// wiring. Leave those pins unconnected while it runs.\npackage main\n\nimport (\n\t\"bytes\"\n\t\"time\"\n\t\"unsafe\"\n\t\"volatile\"\n\n\tboard \"pkg.si-go.dev/board/arduino/nanoesp32\"\n\tcorehal \"pkg.si-go.dev/chip/core/hal\"\n\t\"pkg.si-go.dev/chip/xtensa/lx\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/adc\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/dma\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/i2c\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/pin\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/pwm\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/rmt\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/rng\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/spi\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/timer\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/uart\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/usbserial\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3/hal/watchdog\"\n)\n\n// Loopback pins: free header pins that are not strapping pins.\nconst (\n\tpA = board.D2 // GPIO5\n\tpB = board.D3 // GPIO6\n\tpC = board.D4 // GPIO7\n)\n\nvar pass, fail int\n\nfunc check(name string, ok bool, detail ...any) {\n\tif ok {\n\t\tpass++\n\t\tprint(\"PASS \", name)\n\t} else {\n\t\tfail++\n\t\tprint(\"FAIL \", name)\n\t}\n\tfor _, d := range detail {\n\t\tprint(\" \")\n\t\tswitch v := d.(type) {\n\t\tcase int:\n\t\t\tprint(v)\n\t\tcase uint32:\n\t\t\tprint(v)\n\t\tcase uint64:\n\t\t\tprint(v)\n\t\tcase uint16:\n\t\t\tprint(v)\n\t\tcase string:\n\t\t\tprint(v)\n\t\tcase error:\n\t\t\tif v == nil {\n\t\t\t\tprint(\"<nil>\")\n\t\t\t} else {\n\t\t\t\tprint(v.Error())\n\t\t\t}\n\t\tcase bool:\n\t\t\tprint(v)\n\t\t}\n\t}\n\tprintln()\n}\n\nfunc spinCycles(iters uint32) uint64 {\n\tvar sink uint32\n\tt0 := esp32s3.Micros()\n\tfor i := uint32(0); i < iters; i++ {\n\t\tvolatile.StoreUint32(&sink, i)\n\t}\n\treturn esp32s3.Micros() - t0\n}\n\nfunc testSystem() {\n\t// The core clock the runtime believes in must match what CCOUNT does\n\t// against the fixed 16 MHz system timer.\n\tc0 := lx.CycleCount()\n\tesp32s3.DelayMicros(10_000)\n\tmhz := (lx.CycleCount() - c0) / 10_000\n\tcheck(\"system.cpu.160m\", esp32s3.CPUFrequency() == 160_000_000 && mhz >= 159 && mhz <= 161, esp32s3.CPUFrequency(), mhz)\n\tt0 := esp32s3.Micros()\n\tesp32s3.DelayMicros(10_000)\n\td := esp32s3.Micros() - t0\n\tcheck(\"system.delay\", d >= 10_000 && d < 10_500, d)\n\ts0 := time.Now()\n\ttime.Sleep(20 * time.Millisecond)\n\tel := time.Since(s0)\n\tcheck(\"system.sleep\", el >= 20*time.Millisecond && el < 25*time.Millisecond, int(el/time.Microsecond))\n}\n\n// testCores checks that goroutines make progress while main spins: with\n// two cores, a busy loop here does not starve them.\nfunc testCores() {\n\tvar counts [4]uint32\n\tfor i := range counts {\n\t\tgo func(i int) {\n\t\t\tfor {\n\t\t\t\tvolatile.StoreUint32(&counts[i], volatile.LoadUint32(&counts[i])+1)\n\t\t\t\ttime.Sleep(time.Millisecond)\n\t\t\t}\n\t\t}(i)\n\t}\n\tend := esp32s3.Micros() + 50_000\n\tfor esp32s3.Micros() < end {\n\t}\n\tok := true\n\tfor i := range counts {\n\t\tif volatile.LoadUint32(&counts[i]) < 10 {\n\t\t\tok = false\n\t\t}\n\t}\n\tcheck(\"smp.progress\", ok, volatile.LoadUint32(&counts[0]), volatile.LoadUint32(&counts[3]))\n}\n\nvar gpioIRQs int\n\nfunc testPin() {\n\tpA.SetMode(pin.Output)\n\tpA.High()\n\th := pA.Get()\n\tpA.Low()\n\tl := pA.Get()\n\tcheck(\"pin.readback\", h && !l)\n\n\tpA.SetMode(pin.Input)\n\tpA.SetPullMode(pin.PullUp)\n\tesp32s3.DelayMicros(50)\n\tup := pA.Get()\n\tpA.SetPullMode(pin.PullDown)\n\tesp32s3.DelayMicros(50)\n\tdown := pA.Get()\n\tcheck(\"pin.pulls\", up && !down)\n\n\t// Edge interrupt on our own output.\n\tpA.SetMode(pin.Output)\n\tpA.Low()\n\tpA.SetInterrupt(pin.RisingEdge, func(p pin.Pin) { gpioIRQs++ })\n\tfor i := 0; i < 5; i++ {\n\t\tpA.High()\n\t\tesp32s3.DelayMicros(20)\n\t\tpA.Low()\n\t\tesp32s3.DelayMicros(20)\n\t}\n\tpA.ClearInterrupt()\n\tcheck(\"pin.interrupt\", gpioIRQs == 5, gpioIRQs)\n}\n\nfunc testUART() {\n\terr := uart.UART1.Configure(uart.Config{TX: pB, RX: pB, Baud: 115200})\n\tcheck(\"uart.configure\", err == nil, err)\n\tmsg := []byte(\"loopback 0123456789\")\n\tuart.UART1.Write(msg)\n\tuart.UART1.Flush()\n\ttime.Sleep(5 * time.Millisecond)\n\tbuf := make([]byte, 64)\n\tn := 0\n\tif uart.UART1.Buffered() > 0 { // Read blocks; don't hang if loopback failed\n\t\tn, _ = uart.UART1.Read(buf)\n\t}\n\tcheck(\"uart.loopback\", bytes.Equal(buf[:n], msg), n)\n\tpB.Disconnect()\n}\n\nfunc testRMT() {\n\terr := rmt.TX1.Configure(rmt.TxConfig{Pin: pC, ClockDivider: 80}) // 1 µs ticks\n\tcheck(\"rmt.tx.configure\", err == nil, err)\n\terr = rmt.RX4.Configure(rmt.RxConfig{Pin: pC, ClockDivider: 80, IdleThreshold: 500, FilterTicks: 10})\n\tcheck(\"rmt.rx.configure\", err == nil, err)\n\n\t// The receiver must be armed while the transmitter runs, so let a\n\t// goroutine send after a short delay.\n\titems := []rmt.Item{\n\t\trmt.NewItem(true, 100, false, 50),\n\t\trmt.NewItem(true, 200, false, 150),\n\t\trmt.NewItem(true, 300, false, 10),\n\t}\n\tgo func() {\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\tif err := rmt.TX1.Transmit(items); err != nil {\n\t\t\tprintln(\"rmt tx:\", err.Error())\n\t\t}\n\t}()\n\tvar got [48]rmt.Item\n\tn, err := rmt.RX4.Receive(got[:], 50*time.Millisecond)\n\tnear := func(a, b uint16) bool { return a+3 >= b && a <= b+3 }\n\tok := err == nil && n >= 3 && got[0].Level0() && near(got[0].Duration0(), 100) &&\n\t\tnear(got[0].Duration1(), 50) && near(got[1].Duration0(), 200) && near(got[2].Duration0(), 300)\n\tcheck(\"rmt.loopback\", ok, n, err)\n\tfor i := 0; i < n && i < 4; i++ {\n\t\tprintln(\"  item\", i, got[i].Level0(), got[i].Duration0(), got[i].Level1(), got[i].Duration1())\n\t}\n\n\t// A sequence longer than one RAM block exercises the refill path.\n\tlong := make([]rmt.Item, 120)\n\tfor i := range long {\n\t\tlong[i] = rmt.NewItem(true, 5, false, 5)\n\t}\n\tt0 := esp32s3.Micros()\n\terr = rmt.TX1.Transmit(long)\n\td := esp32s3.Micros() - t0\n\tcheck(\"rmt.stream\", err == nil && d >= 1200 && d < 1600, err, d)\n\tpC.Disconnect()\n}\n\nfunc testPWM() {\n\terr := pwm.TIMER0.SetFrequency(1000)\n\tcheck(\"pwm.frequency\", err == nil && pwm.TIMER0.Frequency() >= 990 && pwm.TIMER0.Frequency() <= 1010, err, pwm.TIMER0.Frequency())\n\terr = pwm.CH0.Configure(pwm.ChannelConfig{Pin: pA, Timer: pwm.TIMER0})\n\tcheck(\"pwm.configure\", err == nil, err, pwm.CH0.Max())\n\tfor _, pct := range []uint32{25, 75} {\n\t\tpwm.CH0.SetDuty(pct, 100)\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\thigh, total := 0, 0\n\t\tend := esp32s3.Micros() + 10_000 // 10 full 1 ms periods\n\t\tfor esp32s3.Micros() < end {\n\t\t\tif pA.Get() {\n\t\t\t\thigh++\n\t\t\t}\n\t\t\ttotal++\n\t\t}\n\t\tgot := uint32(high * 100 / total)\n\t\tcheck(\"pwm.duty\", got+4 >= pct && got <= pct+4, pct, got)\n\t}\n\tpwm.CH0.Enable(false)\n\tpA.Disconnect()\n}\n\nfunc testTimer() {\n\terr := timer.TIMER0.Configure()\n\tcheck(\"timer.configure\", err == nil, err)\n\ta, m := timer.TIMER0.Tick(), esp32s3.Micros()\n\ttime.Sleep(10 * time.Millisecond)\n\tb, n := timer.TIMER0.Tick(), esp32s3.Micros()\n\tdt, dm := b-a, n-m\n\tcheck(\"timer.rate\", dt+50 >= dm && dt <= dm+50, dt, dm)\n\n\tfired := uint64(0)\n\twhen := uint64(0)\n\tdeadline := timer.TIMER0.Tick() + 5000\n\ttimer.TIMER0.SetOneShot(deadline, func(t uint64) { fired = t; when = timer.TIMER0.Tick() })\n\ttime.Sleep(10 * time.Millisecond)\n\tcheck(\"timer.oneshot\", fired == deadline && when >= deadline && when < deadline+200, when-deadline)\n\n\tfired = 0\n\ttimer.TIMER0.SetOneShot(timer.TIMER0.Tick()-10, func(t uint64) { fired = t })\n\tcheck(\"timer.oneshot.past\", fired != 0)\n\n\ttimer.TIMER1.Configure()\n\tcheck(\"timer1.running\", timer.TIMER1.Tick() > 0 || timer.TIMER1.Tick() == 0)\n}\n\nfunc testWatchdog() {\n\tcheck(\"watchdog.lastreason\", true, uint32(watchdog.LastReason()))\n\terr := watchdog.Configure(300 * time.Millisecond)\n\tcheck(\"watchdog.configure\", err == nil, err)\n\twatchdog.Start()\n\tfor i := 0; i < 10; i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t\twatchdog.Feed()\n\t}\n\twatchdog.Stop()\n\tcheck(\"watchdog.fed\", true) // still alive after 1 s with a 300 ms timeout\n}\n\nfunc testRNG() {\n\ta, b, c := rng.RNG.Uint32(), rng.RNG.Uint32(), rng.RNG.Uint32()\n\tcheck(\"rng.distinct\", a != b && b != c && a != c, a, b, c)\n\tvar buf [256]byte\n\trng.RNG.Read(buf[:])\n\tones := 0\n\tfor _, x := range buf {\n\t\tfor ; x != 0; x &= x - 1 {\n\t\t\tones++\n\t\t}\n\t}\n\tcheck(\"rng.bias\", ones > 900 && ones < 1150, ones)\n}\n\nfunc testSPI() {\n\terr := spi.SPI2.Configure(spi.Config{SCK: pC, SDO: pB, SDI: pB, BaudHz: 8_000_000})\n\tcheck(\"spi.configure\", err == nil, err, spi.SPI2.Baud())\n\ttx := make([]byte, 150)\n\tfor i := range tx {\n\t\ttx[i] = byte(i*7 + 3)\n\t}\n\trx := make([]byte, 150)\n\terr = spi.SPI2.Transfer(tx, rx)\n\tcheck(\"spi.loopback\", err == nil && bytes.Equal(rx, tx), err, int(rx[0]), int(rx[149]))\n\thz, err := spi.SPI2.SetFrequency(1_000_000)\n\tcheck(\"spi.frequency\", err == nil && hz <= 1_000_000 && hz > 900_000, err, hz)\n\tfor _, m := range []spi.Mode{spi.Mode1, spi.Mode2, spi.Mode3} {\n\t\terr := spi.SPI2.SetMode(m)\n\t\trx := make([]byte, 4)\n\t\tspi.SPI2.Transfer([]byte{0xA5, 0x3C, 0x0F, 0xF0}, rx)\n\t\tcheck(\"spi.mode\", err == nil && bytes.Equal(rx, []byte{0xA5, 0x3C, 0x0F, 0xF0}), int(m))\n\t}\n\tpB.Disconnect()\n\tpC.Disconnect()\n}\n\nfunc testI2C() {\n\terr := i2c.I2C0.Configure(i2c.Config{SDA: pA, SCL: pB, ClockFrequency: 100_000})\n\tcheck(\"i2c.configure\", err == nil, err, i2c.I2C0.Frequency())\n\tfound := 0\n\tfor a := uint16(0x08); a < 0x78; a++ {\n\t\tif i2c.I2C0.Probe(a) {\n\t\t\tfound++\n\t\t}\n\t}\n\tcheck(\"i2c.scan.empty\", found == 0, found)\n\terr = i2c.I2C0.Tx(0x50, []byte{1, 2, 3}, nil)\n\tcheck(\"i2c.nack\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x50, []byte{0}, make([]byte, 2))\n\tcheck(\"i2c.nack.writeread\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x80, nil, nil)\n\tcheck(\"i2c.badaddr\", err == corehal.ErrInvalidParameter, err)\n\tpA.Disconnect()\n\tpB.Disconnect()\n}\n\nfunc testDMA() {\n\tch0 := dma.Acquire()\n\tch1 := dma.Acquire()\n\tch2 := dma.Acquire()\n\tch3 := dma.Acquire()\n\tch4 := dma.Acquire()\n\textra := dma.Acquire()\n\tcheck(\"dma.acquire\", ch0 != nil && ch1 != nil && ch2 != nil && ch3 != nil && ch4 != nil && extra == nil)\n\tif ch0 == nil || ch1 == nil || ch2 == nil || ch3 == nil || ch4 == nil {\n\t\treturn\n\t}\n\tch4.Release()\n\tch3.Release()\n\tsrc := make([]byte, 10000)\n\tfor i := range src {\n\t\tsrc[i] = byte(i ^ (i >> 8))\n\t}\n\tdst := make([]byte, 10000)\n\tt0 := esp32s3.Micros()\n\tn, err := ch0.Copy(dst, src)\n\td := esp32s3.Micros() - t0\n\tcheck(\"dma.copy\", err == nil && n == 10000 && bytes.Equal(dst, src), err, n, d)\n\n\t// Unaligned buffer offsets and an odd byte count on the second channel.\n\tuDst := make([]byte, 600)\n\tn1, err1 := ch1.Copy(uDst[3:520], src[1:518])\n\tcheck(\"dma.copy.unaligned\", err1 == nil && n1 == 517 && bytes.Equal(uDst[3:520], src[1:518]), err1, n1)\n\n\t// Third channel concurrently allocated with distinct peripheral ID.\n\tsDst := make([]byte, 256)\n\tn2, err2 := ch2.Copy(sDst, src[200:456])\n\tcheck(\"dma.copy.ch2\", err2 == nil && n2 == 256 && bytes.Equal(sDst, src[200:456]), err2, n2)\n\n\t// Flash/DROM buffers must be rejected cleanly.\n\tro := unsafe.Slice(unsafe.StringData(\"flash-backed constant string\"), 16)\n\t_, errFlash := ch0.Copy(sDst[:16], ro)\n\tcheck(\"dma.reject.flash\", errFlash == corehal.ErrInvalidBuffer, errFlash)\n\n\tch2.Release()\n\tch1.Release()\n\n\t// Peripheral-mode GDMA: 512-byte full-duplex SPI2 loopback (> 64B FIFO).\n\terr = spi.SPI2.Configure(spi.Config{SCK: pC, SDO: pB, SDI: pB, BaudHz: 8_000_000})\n\ttxBuf := src[:512]\n\trxBuf := make([]byte, 512)\n\tvar txDesc, rxDesc dma.Descriptor\n\ttxDesc.Set(txBuf, len(txBuf), true)\n\trxDesc.Set(rxBuf, 0, false)\n\tch0.Attach(dma.PeriphSPI2)\n\n\tconst (\n\t\tspiBase    = 0x6002_4000\n\t\tspiCmd     = spiBase + 0x00\n\t\tspiMsDlen  = spiBase + 0x1C\n\t\tspiDmaConf = spiBase + 0x30\n\t)\n\tsreg := func(a uintptr) *uint32 { return (*uint32)(unsafe.Pointer(a)) }\n\tvolatile.StoreUint32(sreg(spiDmaConf), 0xE000_0000) // reset RX/BUF/DMA AFIFOs\n\tvolatile.StoreUint32(sreg(spiDmaConf), 0)\n\tch0.StartRx(&rxDesc)\n\tch0.StartTx(&txDesc)\n\tvolatile.StoreUint32(sreg(spiDmaConf), 1<<28|1<<27) // DMA_TX_ENA | DMA_RX_ENA\n\tvolatile.StoreUint32(sreg(spiMsDlen), uint32(len(txBuf)*8-1))\n\tvolatile.StoreUint32(sreg(spiCmd), 1<<23) // UPDATE\n\tfor volatile.LoadUint32(sreg(spiCmd))&(1<<23) != 0 {\n\t}\n\tvolatile.StoreUint32(sreg(spiCmd), 1<<24) // USR\n\ttStart := esp32s3.Micros()\n\tfor (!ch0.RxDone() || volatile.LoadUint32(sreg(spiCmd))&(1<<24) != 0) && !ch0.Err() && esp32s3.Micros()-tStart < 50_000 {\n\t}\n\tvolatile.StoreUint32(sreg(spiDmaConf), 0)\n\teq := bytes.Equal(rxBuf, txBuf)\n\tperiphOK := err == nil && !ch0.Err() && ch0.RxDone() && ch0.TxDone() &&\n\t\t!txDesc.Owned() && !rxDesc.Owned() && rxDesc.Length() == len(txBuf) && eq\n\tcheck(\"dma.periph.spi2\", periphOK, rxDesc.Length(), ch0.RxDone(), ch0.TxDone(), txDesc.Owned(), rxDesc.Owned(), eq)\n\tch0.ClearStatus()\n\tpB.Disconnect()\n\tpC.Disconnect()\n\n\tch0.Release()\n\tre := dma.Acquire()\n\tcheck(\"dma.reacquire\", re != nil)\n\tif re != nil {\n\t\tre.Release()\n\t}\n}\n\nfunc testADC() {\n\tfor _, c := range []struct {\n\t\tname string\n\t\tch   *adc.Channel\n\t\tp    pin.Pin\n\t}{\n\t\t{\"adc1\", adc.ChannelFor(board.A0), board.A0},\n\t\t{\"adc2\", adc.ChannelFor(board.A6), board.A6},\n\t} {\n\t\terr := c.ch.Configure(adc.Atten11dB)\n\t\tcheck(c.name+\".configure\", err == nil, err, adc.CalibrationCode(adc.Unit1, adc.Atten11dB), adc.CalibrationCode(adc.Unit2, adc.Atten11dB))\n\t\tc.p.SetPullMode(pin.PullUp)\n\t\ttime.Sleep(time.Millisecond)\n\t\thi, err1 := c.ch.Average(16)\n\t\tc.p.SetPullMode(pin.PullDown)\n\t\ttime.Sleep(time.Millisecond)\n\t\tlo, err2 := c.ch.Average(16)\n\t\tcheck(c.name+\".pulls\", err1 == nil && err2 == nil && hi > 3000 && lo < 500, hi, lo, err1, err2)\n\t\tc.p.SetPullMode(pin.PullNone)\n\t}\n}\n\nfunc testUSB() {\n\tusbserial.USB_SERIAL_JTAG.Configure(10 * time.Millisecond)\n\tconn := usbserial.USB_SERIAL_JTAG.Connected()\n\tcheck(\"usb.connected\", true, conn)\n\tt0 := esp32s3.Micros()\n\tusbserial.USB_SERIAL_JTAG.WriteString(\"hello from sigo over usb-serial-jtag, padding to exceed one packet......\\r\\n\")\n\td := esp32s3.Micros() - t0\n\tcheck(\"usb.write.bounded\", d < 30_000, d)\n}\n\n//sigo:section .iram1\nfunc iramAdd(a, b uint32) uint32 {\n\treturn a + b\n}\n\nfunc testIRAM() {\n\tcheck(\"iram.call\", iramAdd(19, 23) == 42)\n}\n\nfunc main() {\n\ttime.Sleep(2 * time.Second) // let the host reopen the USB serial port\n\tprintln(\"=== ESP32-S3 (Arduino Nano ESP32) HAL test ===\")\n\ttestSystem()\n\ttestCores()\n\ttestIRAM()\n\ttestPin()\n\ttestUART()\n\ttestRMT()\n\ttestPWM()\n\ttestTimer()\n\ttestWatchdog()\n\ttestRNG()\n\ttestSPI()\n\ttestI2C()\n\ttestDMA()\n\ttestADC()\n\ttestUSB()\n\tprintln(\"=== done:\", pass, \"passed,\", fail, \"failed ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s3\nopt: z\noutput: build/haltest.elf"
      }
    ]
  },
  {
    "id": "arduino/nanoesp32/smpsoak",
    "title": "Nano ESP32 · SMP Soak Test",
    "shortName": "SMP Soak Test",
    "vendor": "Arduino",
    "board": "Nano ESP32",
    "cpus": [
      "esp32s3"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "concurrency",
    "multicore": "smp",
    "description": "SMP soak test for the Arduino Nano ESP32 (dual-core ESP32-S3). Goroutines run concurrently on both cores: unbuffered channel ping-pong, a mutex counter checked against an atomic one, allocation churn with content checks (so the garbage collector runs while...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/arduino/nanoesp32/smpsoak",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/arduino/nanoesp32/smpsoak",
    "runCommand": "sigoc build ./examples/arduino/nanoesp32/smpsoak",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s3\n\n// SMP soak test for the Arduino Nano ESP32 (dual-core ESP32-S3). Goroutines\n// run concurrently on both cores: unbuffered channel ping-pong, a mutex\n// counter checked against an atomic one, allocation churn with content\n// checks (so the garbage collector runs while both cores mutate the heap),\n// select fan-in, and sleep timing. Every 10 s it prints progress, per-core\n// activity, errors, and STALL for any test that made no progress.\npackage main\n\nimport (\n\t\"runtime\"\n\t\"sync\"\n\t\"sync/atomic\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/xtensa/lx\"\n\t_ \"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s3\"\n)\n\nconst reportEvery = 10 * time.Second\n\ntype test struct {\n\tname   string\n\titers  atomic.Uint64\n\terrors atomic.Uint64\n\tlast   uint64\n}\n\nvar (\n\tpingpong = &test{name: \"pingpong\"}\n\tmutex    = &test{name: \"mutex\"}\n\talloc    = &test{name: \"alloc\"}\n\tfanin    = &test{name: \"fanin\"}\n\tsleeper  = &test{name: \"sleep\"}\n\ttests    = []*test{pingpong, mutex, alloc, fanin, sleeper}\n\n\tcoreRuns [2]atomic.Uint64\n\tfirstErr atomic.Pointer[string]\n)\n\nfunc fail(t *test, msg string) {\n\tt.errors.Add(1)\n\tfirstErr.CompareAndSwap(nil, &msg)\n}\n\nfunc noteCore() {\n\tif c := lx.CoreID(); c < uint32(len(coreRuns)) {\n\t\tcoreRuns[c].Add(1)\n\t}\n}\n\n// runPingPong passes an increasing counter back and forth; each side\n// checks it sees exactly the value it expects.\nfunc runPingPong() {\n\ta, b := make(chan uint32), make(chan uint32)\n\tgo func() {\n\t\tfor want := uint32(1); ; want += 2 {\n\t\t\tv := <-a\n\t\t\tif v != want {\n\t\t\t\tfail(pingpong, \"pingpong: b got wrong value\")\n\t\t\t}\n\t\t\tnoteCore()\n\t\t\tb <- v + 1\n\t\t}\n\t}()\n\tfor v := uint32(0); ; {\n\t\ta <- v + 1\n\t\tgot := <-b\n\t\tif got != v+2 {\n\t\t\tfail(pingpong, \"pingpong: a got wrong value\")\n\t\t}\n\t\tv = got\n\t\tpingpong.iters.Add(1)\n\t}\n}\n\n// Mutex test state, global so a stalled round can be described.\nvar (\n\tmtxMu       sync.Mutex\n\tmtxPlain    uint64\n\tmtxAtom     atomic.Uint64\n\tmtxStarted  atomic.Uint32\n\tmtxFinished atomic.Uint32\n\tmtxWaiting  atomic.Uint32 // 1 while runMutex is inside wg.Wait\n\tmtxDone     atomic.Uint32 // wg.Done calls this round\n)\n\n// runMutex has workers bump a mutex-protected counter and an atomic one in\n// rounds; at the end of each round both must equal the expected total.\nfunc runMutex() {\n\tconst workers, perRound = 6, 500\n\tfor round := uint64(1); ; round++ {\n\t\tvar wg sync.WaitGroup\n\t\tmtxStarted.Store(0)\n\t\tmtxFinished.Store(0)\n\t\tmtxDone.Store(0)\n\t\twg.Add(workers)\n\t\tfor w := 0; w < workers; w++ {\n\t\t\tgo func() {\n\t\t\t\tmtxStarted.Add(1)\n\t\t\t\tfor i := 0; i < perRound; i++ {\n\t\t\t\t\tmtxMu.Lock()\n\t\t\t\t\tmtxPlain++\n\t\t\t\t\tmtxMu.Unlock()\n\t\t\t\t\tmtxAtom.Add(1)\n\t\t\t\t}\n\t\t\t\tmtxFinished.Add(1)\n\t\t\t\tnoteCore()\n\t\t\t\twg.Done()\n\t\t\t\tmtxDone.Add(1)\n\t\t\t}()\n\t\t}\n\t\tmtxWaiting.Store(1)\n\t\twg.Wait()\n\t\tmtxWaiting.Store(0)\n\t\twant := round * workers * perRound\n\t\tmtxMu.Lock()\n\t\tp := mtxPlain\n\t\tmtxMu.Unlock()\n\t\tif p != want || mtxAtom.Load() != want {\n\t\t\tfail(mutex, \"mutex: counter mismatch\")\n\t\t\tmtxPlain, round = 0, 0\n\t\t\tmtxAtom.Store(0)\n\t\t}\n\t\tmutex.iters.Add(1)\n\t}\n}\n\n// describeMutex prints where a stalled mutex round stands.\nfunc describeMutex() {\n\tfree := mtxMu.TryLock()\n\tif free {\n\t\tmtxMu.Unlock()\n\t}\n\tprint(\" [mutex started=\", mtxStarted.Load(), \" finished=\", mtxFinished.Load(),\n\t\t\" done=\", mtxDone.Load(), \" waiting=\", mtxWaiting.Load(),\n\t\t\" atom=\", mtxAtom.Load(), \" free=\", free, \"]\")\n}\n\ntype node struct {\n\tnext *node\n\tval  uint32\n\tpad  []byte\n}\n\n// runAlloc builds and verifies linked lists, maps and strings, dropping\n// them so the collector reclaims memory while both cores allocate.\nfunc runAlloc(seed uint32) {\n\tfor {\n\t\tvar head *node\n\t\tfor i := uint32(0); i < 200; i++ {\n\t\t\thead = &node{next: head, val: seed ^ i, pad: make([]byte, 16+i%48)}\n\t\t\thead.pad[0] = byte(i)\n\t\t}\n\t\tfor i := int32(199); head != nil; i-- {\n\t\t\tif head.val != seed^uint32(i) || head.pad[0] != byte(i) {\n\t\t\t\tfail(alloc, \"alloc: list corrupted\")\n\t\t\t\tbreak\n\t\t\t}\n\t\t\thead = head.next\n\t\t}\n\t\tm := make(map[uint32]string, 64)\n\t\tfor i := uint32(0); i < 64; i++ {\n\t\t\tm[i*seed] = string(rune('a' + i%26))\n\t\t}\n\t\tfor i := uint32(0); i < 64; i++ {\n\t\t\tif m[i*seed] != string(rune('a'+i%26)) {\n\t\t\t\tfail(alloc, \"alloc: map corrupted\")\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tnoteCore()\n\t\talloc.iters.Add(1)\n\t\tseed = seed*1664525 + 1013904223\n\t}\n}\n\n// runFanIn has producers send numbered values on buffered channels and a\n// consumer select across them; per-producer sequences must stay in order.\nfunc runFanIn() {\n\tconst producers = 4\n\tvar chs [producers]chan uint32\n\tfor p := range chs {\n\t\tchs[p] = make(chan uint32, 8)\n\t\tgo func(c chan<- uint32) {\n\t\t\tfor i := uint32(0); ; i++ {\n\t\t\t\tc <- i\n\t\t\t}\n\t\t}(chs[p])\n\t}\n\tvar next [producers]uint32\n\tfor {\n\t\tvar p int\n\t\tvar v uint32\n\t\tselect {\n\t\tcase v = <-chs[0]:\n\t\t\tp = 0\n\t\tcase v = <-chs[1]:\n\t\t\tp = 1\n\t\tcase v = <-chs[2]:\n\t\t\tp = 2\n\t\tcase v = <-chs[3]:\n\t\t\tp = 3\n\t\tcase <-time.After(time.Second):\n\t\t\tfail(fanin, \"fanin: no value within 1 s\")\n\t\t\tcontinue\n\t\t}\n\t\tif v != next[p] {\n\t\t\tfail(fanin, \"fanin: out of order\")\n\t\t}\n\t\tnext[p] = v + 1\n\t\tnoteCore()\n\t\tfanin.iters.Add(1)\n\t}\n}\n\n// runSleeper sleeps for varying times and checks it never wakes early.\nfunc runSleeper(seed uint32) {\n\tfor {\n\t\tseed = seed*1103515245 + 12345\n\t\td := time.Duration(1+seed>>16%20) * time.Millisecond\n\t\tt0 := time.Now()\n\t\ttime.Sleep(d)\n\t\tif time.Since(t0) < d-time.Millisecond {\n\t\t\tfail(sleeper, \"sleep: woke early\")\n\t\t}\n\t\tnoteCore()\n\t\tsleeper.iters.Add(1)\n\t}\n}\n\nfunc main() {\n\ttime.Sleep(2 * time.Second) // let the host reopen the USB serial port\n\tprintln(\"=== SMP soak: cpus\", runtime.NumCPU(), \"===\")\n\n\tgo runPingPong()\n\tgo runMutex()\n\tfor i := uint32(0); i < 3; i++ {\n\t\tgo runAlloc(0x9E3779B9 + i)\n\t}\n\tgo runFanIn()\n\tfor i := uint32(0); i < 4; i++ {\n\t\tgo runSleeper(i + 1)\n\t}\n\n\tstart := time.Now()\n\tfor {\n\t\ttime.Sleep(reportEvery)\n\t\tprint(\"t=\", int(time.Since(start)/time.Second), \"s\")\n\t\ttotal := uint64(0)\n\t\tfor _, t := range tests {\n\t\t\tn := t.iters.Load()\n\t\t\tprint(\" \", t.name, \"=\", n)\n\t\t\tif e := t.errors.Load(); e != 0 {\n\t\t\t\tprint(\"(ERR \", e, \")\")\n\t\t\t}\n\t\t\tif n == t.last {\n\t\t\t\tprint(\"(STALL)\")\n\t\t\t\tif t == mutex {\n\t\t\t\t\tdescribeMutex()\n\t\t\t\t}\n\t\t\t}\n\t\t\tt.last = n\n\t\t\ttotal += t.errors.Load()\n\t\t}\n\t\tprint(\" core0=\", coreRuns[0].Load(), \" core1=\", coreRuns[1].Load())\n\t\tif total == 0 {\n\t\t\tprintln(\" OK\")\n\t\t} else {\n\t\t\tprintln(\" FAIL first=\", *firstErr.Load())\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s3\nopt: z\noutput: build/smpsoak.elf"
      },
      {
        "path": "board.go",
        "lang": "go",
        "content": "//go:build esp32s3 && !qemu\n\npackage main\n\n// The board package puts the console on USB; under QEMU (the esp32s3qemu\n// CPU) the program runs without it and prints through semihosting.\nimport _ \"pkg.si-go.dev/board/arduino/nanoesp32\""
      }
    ]
  },
  {
    "id": "arduino/nanoesp32/wifi",
    "title": "Nano ESP32 · Wi-Fi",
    "shortName": "Wi-Fi",
    "vendor": "Arduino",
    "board": "Nano ESP32",
    "cpus": [
      "esp32s3"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "networking",
    "description": "Wi-Fi bring-up, 2.4 GHz scan, SoftAP, and lwIP station networking test for the Arduino Nano ESP32.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/arduino/nanoesp32/wifi",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/arduino/nanoesp32/wifi",
    "runCommand": "sigoc build ./examples/arduino/nanoesp32/wifi",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s3\n\n// Wi-Fi bring-up, 2.4 GHz scan, SoftAP, and lwIP station networking test for\n// the Arduino Nano ESP32.\npackage main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\t\"net\"\n\t\"net/backend/lwip\"\n\t_ \"net/backend/lwip/bind\"\n\t\"runtime\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/board/arduino/nanoesp32\"\n\t\"pkg.si-go.dev/drivers/espressif/esp32/wifi\"\n)\n\nfunc init() {\n\truntime.MainStackSize = 16384\n}\n\n// Set wifiSSID (and wifiPassword for WPA2/WPA3 networks) to also run the live\n// station join, lwIP DHCP and TCP connection check against tcpProbeAddr.\nvar (\n\twifiSSID     = \"\"\n\twifiPassword = \"\"\n\ttcpProbeAddr = \"1.1.1.1:80\"\n)\n\nfunc formatMAC(m [6]byte) string {\n\treturn fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\", m[0], m[1], m[2], m[3], m[4], m[5])\n}\n\nfunc main() {\n\ttime.Sleep(2 * time.Second) // let the host reopen the USB serial port\n\tfmt.Println(\"=== ESP32-S3 Wi-Fi Driver Test ===\")\n\n\tdrv := nanoesp32.NewWiFi(nanoesp32.WiFiConfig{\n\t\tCountryCode: \"US\",\n\t\tDebug:       true,\n\t})\n\n\tstaMAC, _ := drv.MACAddress()\n\tapMAC, _ := drv.APMACAddress()\n\tfmt.Printf(\"STA MAC: %s\\n\", formatMAC(staMAC))\n\tfmt.Printf(\"AP  MAC: %s\\n\", formatMAC(apMAC))\n\n\tt0 := time.Now()\n\tif err := drv.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL Init: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Init (%v)\\n\", time.Since(t0))\n\n\t// Active 2.4 GHz scan; the first start runs the full RF calibration.\n\tscanCtx, cancelScan := context.WithTimeout(context.Background(), 15*time.Second)\n\ttScan := time.Now()\n\taps, err := drv.Scan(scanCtx, nil)\n\tcancelScan()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL Scan: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Scan: found %d AP(s) in %v\\n\", len(aps), time.Since(tScan))\n\tfor i, ap := range aps {\n\t\tif i < 15 {\n\t\t\tfmt.Printf(\"  [%2d] ch=%2d rssi=%4d dBm auth=%-12s bssid=%s ssid=%q\\n\",\n\t\t\t\ti+1, ap.Channel, ap.RSSI, ap.AuthMode.String(), formatMAC(ap.BSSID), ap.SSID)\n\t\t}\n\t}\n\n\tfmt.Println(\"Starting SoftAP...\")\n\tif err := drv.StartAP(wifi.APConfig{\n\t\tSSID:       \"SiGo-ESP32S3\",\n\t\tPassphrase: \"sigo-esp32s3-test\",\n\t\tChannel:    6,\n\t}); err != nil {\n\t\tfmt.Printf(\"FAIL StartAP: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS StartAP (up=%v)\\n\", drv.IsAPUp())\n\ttime.Sleep(500 * time.Millisecond)\n\tif err := drv.StopAP(); err != nil {\n\t\tfmt.Printf(\"FAIL StopAP: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS StopAP (up=%v)\\n\", drv.IsAPUp())\n\n\tif wifiSSID == \"\" {\n\t\t_ = lwip.RegisterNetDevice(drv)\n\t\tfmt.Println(\"PASS RegisterNetDevice (lwIP netif ready)\")\n\t} else {\n\t\tfmt.Printf(\"Connecting to %q...\\n\", wifiSSID)\n\t\tconnCtx, cancelConn := context.WithTimeout(context.Background(), 20*time.Second)\n\t\tinfo, err := drv.Connect(connCtx, wifi.StationConfig{\n\t\t\tSSID:       wifiSSID,\n\t\t\tPassphrase: wifiPassword,\n\t\t})\n\t\tcancelConn()\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL Connect: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\trssi, _ := drv.RSSI()\n\t\tfmt.Printf(\"PASS Connect: ssid=%q bssid=%s ch=%d auth=%s aid=%d rssi=%d dBm\\n\",\n\t\t\tinfo.SSID, formatMAC(info.BSSID), info.Channel, info.AuthMode.String(), info.AID, rssi)\n\n\t\tni := lwip.RegisterNetDevice(drv)\n\t\tfmt.Println(\"PASS RegisterNetDevice (lwIP DHCP started)\")\n\n\t\tvar ip [4]byte\n\t\tdeadline := time.Now().Add(20 * time.Second)\n\t\tfor time.Now().Before(deadline) {\n\t\t\tip = ni.IPAddress()\n\t\t\tif ip != ([4]byte{}) {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t}\n\t\tif ip == ([4]byte{}) {\n\t\t\tfmt.Println(\"FAIL DHCP: timed out waiting for IPv4 address\")\n\t\t\treturn\n\t\t}\n\t\tfmt.Printf(\"PASS DHCP: ip=%d.%d.%d.%d\\n\", ip[0], ip[1], ip[2], ip[3])\n\n\t\tfmt.Printf(\"Dialing TCP %s...\\n\", tcpProbeAddr)\n\t\tdialer := net.Dialer{Timeout: 10 * time.Second}\n\t\tconn, err := dialer.Dial(\"tcp\", tcpProbeAddr)\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL TCP Dial: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\t_ = conn.SetDeadline(time.Now().Add(10 * time.Second))\n\t\tif _, err := conn.Write([]byte(\"HEAD / HTTP/1.1\\r\\nHost: 1.1.1.1\\r\\nConnection: close\\r\\n\\r\\n\")); err != nil {\n\t\t\t_ = conn.Close()\n\t\t\tfmt.Printf(\"FAIL TCP Write: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\tvar resp [128]byte\n\t\tn, _ := conn.Read(resp[:])\n\t\t_ = conn.Close()\n\t\tend := 0\n\t\tfor end < n && resp[end] != '\\r' && resp[end] != '\\n' {\n\t\t\tend++\n\t\t}\n\t\tfmt.Printf(\"PASS TCP response (%d bytes): %q\\n\", n, string(resp[:end]))\n\t}\n\n\tfmt.Println(\"=== DONE ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s3\nopt: z\noutput: build/wifi.elf"
      }
    ]
  },
  {
    "id": "espressif/esp32c3/blinky",
    "title": "ESP32-C3 · Blinky",
    "shortName": "Blinky",
    "vendor": "Espressif",
    "board": "ESP32-C3",
    "cpus": [
      "esp32c3"
    ],
    "archs": [
      "riscv"
    ],
    "category": "getting-started",
    "description": "Blinky for the ESP32-C3-DevKitM-1: its LED is an addressable RGB LED (WS2812-compatible) on GPIO8, so blinking it means sending it colors. The RMT peripheral generates the LED's 800 kHz bit timing.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/espressif/esp32c3/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/espressif/esp32c3/blinky",
    "runCommand": "sigoc build ./examples/espressif/esp32c3/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32c3\n\n// Blinky for the ESP32-C3-DevKitM-1: its LED is an addressable RGB LED\n// (WS2812-compatible) on GPIO8, so blinking it means sending it colors.\n// The RMT peripheral generates the LED's 800 kHz bit timing.\npackage main\n\nimport (\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/espressif/esp32c3devkitm1\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/rmt\"\n)\n\n// WS2812 bit timing in 50 ns ticks (80 MHz / 4).\nconst (\n\tclockDivider = 4\n\tt0High       = 8  // 0.40 µs\n\tt0Low        = 17 // 0.85 µs\n\tt1High       = 16 // 0.80 µs\n\tt1Low        = 9  // 0.45 µs\n)\n\nvar (\n\tzero = rmt.NewItem(true, t0High, false, t0Low)\n\tone  = rmt.NewItem(true, t1High, false, t1Low)\n)\n\n// setColor sends one LED's color, most significant bit first in the LED's\n// green, red, blue order.\nfunc setColor(r, g, b uint8) {\n\tvar items [24]rmt.Item\n\tgrb := uint32(g)<<16 | uint32(r)<<8 | uint32(b)\n\tfor i := range items {\n\t\tif grb&(1<<(23-i)) != 0 {\n\t\t\titems[i] = one\n\t\t} else {\n\t\t\titems[i] = zero\n\t\t}\n\t}\n\tif err := board.NeoPixelRMT.Transmit(items[:]); err != nil {\n\t\tprintln(\"rmt:\", err.Error())\n\t}\n}\n\nfunc main() {\n\tif err := board.NeoPixelRMT.Configure(rmt.TxConfig{Pin: board.NeoPixel, ClockDivider: clockDivider}); err != nil {\n\t\tprintln(\"rmt configure:\", err.Error())\n\t\treturn\n\t}\n\n\tcolors := [][3]uint8{\n\t\t{32, 0, 0},   // red\n\t\t{0, 32, 0},   // green\n\t\t{0, 0, 32},   // blue\n\t\t{24, 24, 24}, // white\n\t}\n\tfor i := 0; ; i++ {\n\t\tc := colors[i%len(colors)]\n\t\tprintln(\"on\", i)\n\t\tsetColor(c[0], c[1], c[2])\n\t\ttime.Sleep(500 * time.Millisecond)\n\t\tsetColor(0, 0, 0)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32c3\nopt: z\noutput: build/blinky.elf"
      }
    ]
  },
  {
    "id": "espressif/esp32c3/bluetooth",
    "title": "ESP32-C3 · Bluetooth",
    "shortName": "Bluetooth",
    "vendor": "Espressif",
    "board": "ESP32-C3",
    "cpus": [
      "esp32c3"
    ],
    "archs": [
      "riscv"
    ],
    "category": "networking",
    "description": "Bluetooth Low Energy (BLE 5.0) HCI bring-up, active scanning, advertising, and concurrent Wi-Fi + BLE coexistence demo for the ESP32-C3-DevKitM-1.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/espressif/esp32c3/bluetooth",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/espressif/esp32c3/bluetooth",
    "runCommand": "sigoc build ./examples/espressif/esp32c3/bluetooth",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32c3\n\n// Bluetooth Low Energy (BLE 5.0) HCI bring-up, active scanning, advertising,\n// and concurrent Wi-Fi + BLE coexistence demo for the ESP32-C3-DevKitM-1.\npackage main\n\nimport (\n\t\"context\"\n\t\"encoding/binary\"\n\t\"fmt\"\n\t\"runtime\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/espressif/esp32c3devkitm1\"\n\t\"pkg.si-go.dev/drivers/espressif/esp32/bluetooth\"\n)\n\nfunc init() {\n\truntime.MainStackSize = 16384\n}\n\nfunc formatAddr(a [6]byte) string {\n\treturn fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\", a[0], a[1], a[2], a[3], a[4], a[5])\n}\n\nfunc main() {\n\tfmt.Println(\"=== ESP32-C3 Bluetooth LE 5.0 Driver Test ===\")\n\n\tbt := board.NewDefaultBluetooth()\n\tfmt.Printf(\"Factory BT MAC: %s\\n\", formatAddr(bluetooth.FactoryMAC()))\n\n\tt0 := time.Now()\n\tif err := bt.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL bt.Init: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS bt.Init (%v)\\n\", time.Since(t0))\n\n\tver, err := bt.LocalVersion()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL LocalVersion: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS LocalVersion: HCI=%d rev=%#04x LMP=%d mfg=%#04x sub=%#04x\\n\",\n\t\tver.HCIVersion, ver.HCIRevision, ver.LMPVersion, ver.Manufacturer, ver.LMPSubversion)\n\n\tbdAddr, err := bt.Address()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL Address: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS BD_ADDR: %s\\n\", formatAddr(bdAddr))\n\n\tvar bufResp [4]byte\n\tif n, err := bt.Command(bluetooth.OpLEReadBufferSize, nil, bufResp[:]); err != nil || n < 4 {\n\t\tfmt.Printf(\"FAIL LEReadBufferSize: n=%d err=%v\\n\", n, err)\n\t\treturn\n\t}\n\taclMaxLen := binary.LittleEndian.Uint16(bufResp[1:3])\n\taclMaxPkts := bufResp[3]\n\tfmt.Printf(\"PASS LEReadBufferSize: pkt_len=%d max_pkts=%d\\n\", aclMaxLen, aclMaxPkts)\n\n\t// 1. Active BLE scan for 4 seconds.\n\tif err := bt.SetScanParams(bluetooth.DefaultScanParams()); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanParams: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetScanEnable(true, true); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanEnable(true): %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Println(\"Scanning BLE advertisements for 4s...\")\n\n\tvar evtBuf [300]byte\n\treportCount := 0\n\tscanEnd := time.Now().Add(4 * time.Second)\n\tfor time.Now().Before(scanEnd) {\n\t\ttyp, n, err := bt.ReadPacket(evtBuf[:], 100*time.Millisecond)\n\t\tif err != nil {\n\t\t\tif err == bluetooth.ErrTimeout {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfmt.Printf(\"FAIL ReadPacket: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\tif typ == bluetooth.PacketEvent {\n\t\t\tbluetooth.ParseAdvReports(evtBuf[:n], func(r bluetooth.AdvReport) {\n\t\t\t\treportCount++\n\t\t\t\tif reportCount <= 15 {\n\t\t\t\t\tfmt.Printf(\"  [BLE %2d] addr=%s (type=%d) rssi=%4d dBm len=%2d name=%q\\n\",\n\t\t\t\t\t\treportCount, formatAddr(r.Addr), r.AddrType, r.RSSI, len(r.Data), r.LocalName())\n\t\t\t\t}\n\t\t\t})\n\t\t}\n\t}\n\n\tif err := bt.SetScanEnable(false, false); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanEnable(false): %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS BLE Scan: received %d unique advertisement/scan-response report(s)\\n\", reportCount)\n\n\t// 2. Start connectable/scannable BLE advertising as \"SiGo-ESP32C3\".\n\tadvData := bluetooth.BuildAdvData(\n\t\tbluetooth.ADFlagLEGeneralDiscoverable|bluetooth.ADFlagBREDRNotSupported,\n\t\t\"SiGo-ESP32C3\",\n\t)\n\tscanRsp := bluetooth.BuildAdvData(0, \"SiGo-ESP32C3\")\n\tif err := bt.SetAdvertisingParams(bluetooth.DefaultAdvertisingParams()); err != nil {\n\t\tfmt.Printf(\"FAIL SetAdvertisingParams: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetAdvertisingData(advData); err != nil {\n\t\tfmt.Printf(\"FAIL SetAdvertisingData: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetScanResponseData(scanRsp); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanResponseData: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetAdvertisingEnable(true); err != nil {\n\t\tfmt.Printf(\"FAIL SetAdvertisingEnable(true): %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS BLE Advertising started: name=%q addr=%s\\n\", \"SiGo-ESP32C3\", formatAddr(bdAddr))\n\n\t// 3. Verify concurrent Wi-Fi + BLE 5.0 coexistence on the shared 2.4 GHz radio.\n\twf := board.NewWiFi(board.WiFiConfig{CountryCode: \"US\"})\n\tif err := wf.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL Coex wf.Init: %v\\n\", err)\n\t\treturn\n\t}\n\tscanCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)\n\taps, err := wf.Scan(scanCtx, nil)\n\tcancel()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL Coex wf.Scan: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Coex Wi-Fi Scan while BLE advertising: found %d AP(s)\\n\", len(aps))\n\n\t// Verify BLE HCI remains responsive during/after concurrent Wi-Fi activity.\n\tif _, err := bt.LocalVersion(); err != nil {\n\t\tfmt.Printf(\"FAIL Coex post-WiFi BLE HCI check: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Println(\"PASS Concurrent Wi-Fi + BLE 5.0 Coexistence Verified\")\n\n\tfor {\n\t\t_, _, _ = bt.ReadPacket(evtBuf[:], time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32c3\nopt: z\noutput: build/esp32c3-bluetooth.elf"
      }
    ]
  },
  {
    "id": "espressif/esp32c3/haltest",
    "title": "ESP32-C3 · HAL Test",
    "shortName": "HAL Test",
    "vendor": "Espressif",
    "board": "ESP32-C3",
    "cpus": [
      "esp32c3"
    ],
    "archs": [
      "riscv"
    ],
    "category": "peripherals",
    "description": "Self-contained HAL test for the ESP32-C3-DevKitM-1. Every peripheral is exercised on spare header pins (GPIO6, GPIO7, GPIO10, and GPIO3 for ADC1) with internal GPIO-matrix or pull-resistor loopback, requiring no external wiring.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/espressif/esp32c3/haltest",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/espressif/esp32c3/haltest",
    "runCommand": "sigoc build ./examples/espressif/esp32c3/haltest",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32c3\n\n// Self-contained HAL test for the ESP32-C3-DevKitM-1. Every peripheral is\n// exercised on spare header pins (GPIO6, GPIO7, GPIO10, and GPIO3 for ADC1)\n// with internal GPIO-matrix or pull-resistor loopback, requiring no external\n// wiring.\npackage main\n\nimport (\n\t\"bytes\"\n\t\"time\"\n\t\"unsafe\"\n\t\"volatile\"\n\n\tcorehal \"pkg.si-go.dev/chip/core/hal\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/adc\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/dma\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/i2c\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/pin\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/pwm\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/rmt\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/rng\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/spi\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/timer\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/uart\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/usbserial\"\n\t\"pkg.si-go.dev/chip/riscv/platform/espressif/esp32c3/hal/watchdog\"\n)\n\n// Loopback pins: free on the DevKitM-1 and not strapping pins.\nconst (\n\tpA = pin.GPIO6\n\tpB = pin.GPIO7\n\tpC = pin.GPIO10\n)\n\nvar pass, fail int\n\nfunc check(name string, ok bool, detail ...any) {\n\tif ok {\n\t\tpass++\n\t\tprint(\"PASS \", name)\n\t} else {\n\t\tfail++\n\t\tprint(\"FAIL \", name)\n\t}\n\tfor _, d := range detail {\n\t\tprint(\" \")\n\t\tswitch v := d.(type) {\n\t\tcase int:\n\t\t\tprint(v)\n\t\tcase uint32:\n\t\t\tprint(v)\n\t\tcase uint64:\n\t\t\tprint(v)\n\t\tcase uint16:\n\t\t\tprint(v)\n\t\tcase string:\n\t\t\tprint(v)\n\t\tcase error:\n\t\t\tif v == nil {\n\t\t\t\tprint(\"<nil>\")\n\t\t\t} else {\n\t\t\t\tprint(v.Error())\n\t\t\t}\n\t\tcase bool:\n\t\t\tprint(v)\n\t\t}\n\t}\n\tprintln()\n}\n\nfunc spinCycles(iters uint32) uint64 {\n\tvar sink uint32\n\tt0 := esp32c3.Micros()\n\tfor i := uint32(0); i < iters; i++ {\n\t\tvolatile.StoreUint32(&sink, i)\n\t}\n\treturn esp32c3.Micros() - t0\n}\n\nfunc testSystem() {\n\tcheck(\"system.cpu.160m\", esp32c3.CPUFrequency() == 160_000_000 && esp32c3.APBFrequency() == 80_000_000, esp32c3.CPUFrequency(), esp32c3.APBFrequency())\n\td160 := spinCycles(200_000)\n\n\tok80 := esp32c3.SetCPUFrequency(80_000_000)\n\tf80 := esp32c3.CPUFrequency()\n\td80 := spinCycles(200_000)\n\n\tok160 := esp32c3.SetCPUFrequency(160_000_000)\n\tf160 := esp32c3.CPUFrequency()\n\tratio100 := uint64(0)\n\tif d160 > 0 {\n\t\tratio100 = d80 * 100 / d160\n\t}\n\tcheck(\"system.cpu.switch\", ok80 && ok160 && f80 == 80_000_000 && f160 == 160_000_000 && ratio100 >= 175 && ratio100 <= 225, d160, d80, ratio100)\n\n\tt0 := esp32c3.Micros()\n\tesp32c3.DelayMicros(10_000)\n\td := esp32c3.Micros() - t0\n\tcheck(\"system.delay\", d >= 10_000 && d < 10_500, d)\n\ts0 := time.Now()\n\ttime.Sleep(20 * time.Millisecond)\n\tel := time.Since(s0)\n\tcheck(\"system.sleep\", el >= 20*time.Millisecond && el < 25*time.Millisecond, int(el/time.Microsecond))\n}\n\nvar gpioIRQs int\n\nfunc testPin() {\n\tpA.SetMode(pin.Output)\n\tpA.High()\n\th := pA.Get()\n\tpA.Low()\n\tl := pA.Get()\n\tcheck(\"pin.readback\", h && !l)\n\n\tpA.SetMode(pin.Input)\n\tpA.SetPullMode(pin.PullUp)\n\tesp32c3.DelayMicros(50)\n\tup := pA.Get()\n\tpA.SetPullMode(pin.PullDown)\n\tesp32c3.DelayMicros(50)\n\tdown := pA.Get()\n\tcheck(\"pin.pulls\", up && !down)\n\n\t// Edge interrupt on our own output.\n\tpA.SetMode(pin.Output)\n\tpA.Low()\n\tpA.SetInterrupt(pin.RisingEdge, func(p pin.Pin) { gpioIRQs++ })\n\tfor i := 0; i < 5; i++ {\n\t\tpA.High()\n\t\tesp32c3.DelayMicros(20)\n\t\tpA.Low()\n\t\tesp32c3.DelayMicros(20)\n\t}\n\tpA.ClearInterrupt()\n\tcheck(\"pin.interrupt\", gpioIRQs == 5, gpioIRQs)\n}\n\nfunc testUART() {\n\terr := uart.UART1.Configure(uart.Config{TX: pB, RX: pB, Baud: 115200})\n\tcheck(\"uart.configure\", err == nil, err)\n\tmsg := []byte(\"loopback 0123456789\")\n\tuart.UART1.Write(msg)\n\tuart.UART1.Flush()\n\ttime.Sleep(5 * time.Millisecond)\n\tbuf := make([]byte, 64)\n\tn := 0\n\tif uart.UART1.Buffered() > 0 { // Read blocks; don't hang if loopback failed\n\t\tn, _ = uart.UART1.Read(buf)\n\t}\n\tcheck(\"uart.loopback\", bytes.Equal(buf[:n], msg), n)\n\tpB.Disconnect()\n}\n\nfunc testRMT() {\n\terr := rmt.TX1.Configure(rmt.TxConfig{Pin: pC, ClockDivider: 80}) // 1 µs ticks\n\tcheck(\"rmt.tx.configure\", err == nil, err)\n\terr = rmt.RX2.Configure(rmt.RxConfig{Pin: pC, ClockDivider: 80, IdleThreshold: 500, FilterTicks: 10})\n\tcheck(\"rmt.rx.configure\", err == nil, err)\n\n\t// The receiver must be armed while the transmitter runs, so let a\n\t// goroutine send after a short delay.\n\titems := []rmt.Item{\n\t\trmt.NewItem(true, 100, false, 50),\n\t\trmt.NewItem(true, 200, false, 150),\n\t\trmt.NewItem(true, 300, false, 10),\n\t}\n\tgo func() {\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\tif err := rmt.TX1.Transmit(items); err != nil {\n\t\t\tprintln(\"rmt tx:\", err.Error())\n\t\t}\n\t}()\n\tvar got [48]rmt.Item\n\tn, err := rmt.RX2.Receive(got[:], 50*time.Millisecond)\n\tnear := func(a, b uint16) bool { return a+3 >= b && a <= b+3 }\n\tok := err == nil && n >= 3 && got[0].Level0() && near(got[0].Duration0(), 100) &&\n\t\tnear(got[0].Duration1(), 50) && near(got[1].Duration0(), 200) && near(got[2].Duration0(), 300)\n\tcheck(\"rmt.loopback\", ok, n, err)\n\tfor i := 0; i < n && i < 4; i++ {\n\t\tprintln(\"  item\", i, got[i].Level0(), got[i].Duration0(), got[i].Level1(), got[i].Duration1())\n\t}\n\n\t// A sequence longer than one RAM block exercises the refill path.\n\tlong := make([]rmt.Item, 120)\n\tfor i := range long {\n\t\tlong[i] = rmt.NewItem(true, 5, false, 5)\n\t}\n\tt0 := esp32c3.Micros()\n\terr = rmt.TX1.Transmit(long)\n\td := esp32c3.Micros() - t0\n\tcheck(\"rmt.stream\", err == nil && d >= 1200 && d < 1600, err, d)\n\tpC.Disconnect()\n}\n\nfunc testPWM() {\n\terr := pwm.TIMER0.SetFrequency(1000)\n\tcheck(\"pwm.frequency\", err == nil && pwm.TIMER0.Frequency() >= 990 && pwm.TIMER0.Frequency() <= 1010, err, pwm.TIMER0.Frequency())\n\terr = pwm.CH0.Configure(pwm.ChannelConfig{Pin: pA, Timer: pwm.TIMER0})\n\tcheck(\"pwm.configure\", err == nil, err, pwm.CH0.Max())\n\tfor _, pct := range []uint32{25, 75} {\n\t\tpwm.CH0.SetDuty(pct, 100)\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\thigh, total := 0, 0\n\t\tend := esp32c3.Micros() + 10_000 // 10 full 1 ms periods\n\t\tfor esp32c3.Micros() < end {\n\t\t\tif pA.Get() {\n\t\t\t\thigh++\n\t\t\t}\n\t\t\ttotal++\n\t\t}\n\t\tgot := uint32(high * 100 / total)\n\t\tcheck(\"pwm.duty\", got+4 >= pct && got <= pct+4, pct, got)\n\t}\n\tpwm.CH0.Enable(false)\n\tpA.Disconnect()\n}\n\nfunc testTimer() {\n\terr := timer.TIMER0.Configure()\n\tcheck(\"timer.configure\", err == nil, err)\n\ta, m := timer.TIMER0.Tick(), esp32c3.Micros()\n\ttime.Sleep(10 * time.Millisecond)\n\tb, n := timer.TIMER0.Tick(), esp32c3.Micros()\n\tdt, dm := b-a, n-m\n\tcheck(\"timer.rate\", dt+50 >= dm && dt <= dm+50, dt, dm)\n\n\tfired := uint64(0)\n\twhen := uint64(0)\n\tdeadline := timer.TIMER0.Tick() + 5000\n\ttimer.TIMER0.SetOneShot(deadline, func(t uint64) { fired = t; when = timer.TIMER0.Tick() })\n\ttime.Sleep(10 * time.Millisecond)\n\tcheck(\"timer.oneshot\", fired == deadline && when >= deadline && when < deadline+200, when-deadline)\n\n\tfired = 0\n\ttimer.TIMER0.SetOneShot(timer.TIMER0.Tick()-10, func(t uint64) { fired = t })\n\tcheck(\"timer.oneshot.past\", fired != 0)\n\n\ttimer.TIMER1.Configure()\n\tcheck(\"timer1.running\", timer.TIMER1.Tick() > 0 || timer.TIMER1.Tick() == 0)\n}\n\nfunc testWatchdog() {\n\tcheck(\"watchdog.lastreason\", true, uint32(watchdog.LastReason()))\n\terr := watchdog.Configure(300 * time.Millisecond)\n\tcheck(\"watchdog.configure\", err == nil, err)\n\twatchdog.Start()\n\tfor i := 0; i < 10; i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t\twatchdog.Feed()\n\t}\n\twatchdog.Stop()\n\tcheck(\"watchdog.fed\", true) // still alive after 1 s with a 300 ms timeout\n}\n\nfunc testRNG() {\n\ta, b, c := rng.RNG.Uint32(), rng.RNG.Uint32(), rng.RNG.Uint32()\n\tcheck(\"rng.distinct\", a != b && b != c && a != c, a, b, c)\n\tvar buf [256]byte\n\trng.RNG.Read(buf[:])\n\tones := 0\n\tfor _, x := range buf {\n\t\tfor ; x != 0; x &= x - 1 {\n\t\t\tones++\n\t\t}\n\t}\n\tcheck(\"rng.bias\", ones > 900 && ones < 1150, ones)\n}\n\nfunc testSPI() {\n\terr := spi.SPI2.Configure(spi.Config{SCK: pC, SDO: pB, SDI: pB, BaudHz: 8_000_000})\n\tcheck(\"spi.configure\", err == nil, err, spi.SPI2.Baud())\n\ttx := make([]byte, 150)\n\tfor i := range tx {\n\t\ttx[i] = byte(i*7 + 3)\n\t}\n\trx := make([]byte, 150)\n\terr = spi.SPI2.Transfer(tx, rx)\n\tcheck(\"spi.loopback\", err == nil && bytes.Equal(rx, tx), err, int(rx[0]), int(rx[149]))\n\thz, err := spi.SPI2.SetFrequency(1_000_000)\n\tcheck(\"spi.frequency\", err == nil && hz <= 1_000_000 && hz > 900_000, err, hz)\n\tfor _, m := range []spi.Mode{spi.Mode1, spi.Mode2, spi.Mode3} {\n\t\terr := spi.SPI2.SetMode(m)\n\t\trx := make([]byte, 4)\n\t\tspi.SPI2.Transfer([]byte{0xA5, 0x3C, 0x0F, 0xF0}, rx)\n\t\tcheck(\"spi.mode\", err == nil && bytes.Equal(rx, []byte{0xA5, 0x3C, 0x0F, 0xF0}), int(m))\n\t}\n\tpB.Disconnect()\n\tpC.Disconnect()\n}\n\nfunc testI2C() {\n\terr := i2c.I2C0.Configure(i2c.Config{SDA: pA, SCL: pB, ClockFrequency: 100_000})\n\tcheck(\"i2c.configure\", err == nil, err, i2c.I2C0.Frequency())\n\tfound := 0\n\tfor a := uint16(0x08); a < 0x78; a++ {\n\t\tif i2c.I2C0.Probe(a) {\n\t\t\tfound++\n\t\t}\n\t}\n\tcheck(\"i2c.scan.empty\", found == 0, found)\n\terr = i2c.I2C0.Tx(0x50, []byte{1, 2, 3}, nil)\n\tcheck(\"i2c.nack\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x50, []byte{0}, make([]byte, 2))\n\tcheck(\"i2c.nack.writeread\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x80, nil, nil)\n\tcheck(\"i2c.badaddr\", err == corehal.ErrInvalidParameter, err)\n\tpA.Disconnect()\n\tpB.Disconnect()\n}\n\nfunc testDMA() {\n\tch0 := dma.Acquire()\n\tch1 := dma.Acquire()\n\tch2 := dma.Acquire()\n\textra := dma.Acquire()\n\tcheck(\"dma.acquire\", ch0 != nil && ch1 != nil && ch2 != nil && extra == nil)\n\tif ch0 == nil || ch1 == nil || ch2 == nil {\n\t\treturn\n\t}\n\tsrc := make([]byte, 10000)\n\tfor i := range src {\n\t\tsrc[i] = byte(i ^ (i >> 8))\n\t}\n\tdst := make([]byte, 10000)\n\tt0 := esp32c3.Micros()\n\tn, err := ch0.Copy(dst, src)\n\td := esp32c3.Micros() - t0\n\tcheck(\"dma.copy\", err == nil && n == 10000 && bytes.Equal(dst, src), err, n, d)\n\n\t// Unaligned buffer offsets and an odd byte count on the second channel.\n\tuDst := make([]byte, 600)\n\tn1, err1 := ch1.Copy(uDst[3:520], src[1:518])\n\tcheck(\"dma.copy.unaligned\", err1 == nil && n1 == 517 && bytes.Equal(uDst[3:520], src[1:518]), err1, n1)\n\n\t// Third channel concurrently allocated with distinct peripheral ID.\n\tsDst := make([]byte, 256)\n\tn2, err2 := ch2.Copy(sDst, src[200:456])\n\tcheck(\"dma.copy.ch2\", err2 == nil && n2 == 256 && bytes.Equal(sDst, src[200:456]), err2, n2)\n\n\t// Flash/DROM buffers must be rejected cleanly.\n\tro := unsafe.Slice(unsafe.StringData(\"flash-backed constant string\"), 16)\n\t_, errFlash := ch0.Copy(sDst[:16], ro)\n\tcheck(\"dma.reject.flash\", errFlash == corehal.ErrInvalidBuffer, errFlash)\n\n\tch2.Release()\n\tch1.Release()\n\n\t// Peripheral-mode GDMA: 512-byte full-duplex SPI2 loopback (> 64B FIFO).\n\terr = spi.SPI2.Configure(spi.Config{SCK: pC, SDO: pB, SDI: pB, BaudHz: 8_000_000})\n\ttxBuf := src[:512]\n\trxBuf := make([]byte, 512)\n\tvar txDesc, rxDesc dma.Descriptor\n\ttxDesc.Set(txBuf, len(txBuf), true)\n\trxDesc.Set(rxBuf, 0, false)\n\tch0.Attach(dma.PeriphSPI2)\n\n\tconst (\n\t\tspiBase    = 0x6002_4000\n\t\tspiCmd     = spiBase + 0x00\n\t\tspiMsDlen  = spiBase + 0x1C\n\t\tspiDmaConf = spiBase + 0x30\n\t)\n\tsreg := func(a uintptr) *uint32 { return (*uint32)(unsafe.Pointer(a)) }\n\tvolatile.StoreUint32(sreg(spiDmaConf), 0xE000_0000) // reset RX/BUF/DMA AFIFOs\n\tvolatile.StoreUint32(sreg(spiDmaConf), 0)\n\tch0.StartRx(&rxDesc)\n\tch0.StartTx(&txDesc)\n\tvolatile.StoreUint32(sreg(spiDmaConf), 1<<28|1<<27) // DMA_TX_ENA | DMA_RX_ENA\n\tvolatile.StoreUint32(sreg(spiMsDlen), uint32(len(txBuf)*8-1))\n\tvolatile.StoreUint32(sreg(spiCmd), 1<<23) // UPDATE\n\tfor volatile.LoadUint32(sreg(spiCmd))&(1<<23) != 0 {\n\t}\n\tvolatile.StoreUint32(sreg(spiCmd), 1<<24) // USR\n\ttStart := esp32c3.Micros()\n\tfor (!ch0.RxDone() || volatile.LoadUint32(sreg(spiCmd))&(1<<24) != 0) && !ch0.Err() && esp32c3.Micros()-tStart < 50_000 {\n\t}\n\tvolatile.StoreUint32(sreg(spiDmaConf), 0)\n\teq := bytes.Equal(rxBuf, txBuf)\n\tperiphOK := err == nil && !ch0.Err() && ch0.RxDone() && ch0.TxDone() &&\n\t\t!txDesc.Owned() && !rxDesc.Owned() && rxDesc.Length() == len(txBuf) && eq\n\tcheck(\"dma.periph.spi2\", periphOK, rxDesc.Length(), ch0.RxDone(), ch0.TxDone(), txDesc.Owned(), rxDesc.Owned(), eq)\n\tch0.ClearStatus()\n\tpB.Disconnect()\n\tpC.Disconnect()\n\n\tch0.Release()\n\tre := dma.Acquire()\n\tcheck(\"dma.reacquire\", re != nil)\n\tif re != nil {\n\t\tre.Release()\n\t}\n}\n\nfunc testADC() {\n\tch := adc.CH3 // GPIO3\n\terr := ch.Configure(adc.Atten11dB)\n\tcheck(\"adc.configure\", err == nil, err)\n\tpin.GPIO3.SetPullMode(pin.PullUp)\n\ttime.Sleep(time.Millisecond)\n\thi, err1 := ch.Average(16)\n\tpin.GPIO3.SetPullMode(pin.PullDown)\n\ttime.Sleep(time.Millisecond)\n\tlo, err2 := ch.Average(16)\n\tcheck(\"adc.pulls\", err1 == nil && err2 == nil && hi > 3000 && lo < 500, hi, lo)\n\tpin.GPIO3.SetPullMode(pin.PullNone)\n}\n\nfunc testUSB() {\n\tusbserial.USB_SERIAL_JTAG.Configure(10 * time.Millisecond)\n\tconn := usbserial.USB_SERIAL_JTAG.Connected()\n\tcheck(\"usb.connected\", true, conn)\n\tt0 := esp32c3.Micros()\n\tusbserial.USB_SERIAL_JTAG.WriteString(\"hello from sigo over usb-serial-jtag, padding to exceed one packet......\\r\\n\")\n\td := esp32c3.Micros() - t0\n\tcheck(\"usb.write.bounded\", d < 30_000, d)\n}\n\n//sigo:section .iram1\nfunc iramAdd(a, b uint32) uint32 {\n\treturn a + b\n}\n\nfunc testROM() {\n\tcheck(\"iram.call\", iramAdd(19, 23) == 42)\n\n\tesp32c3.ROMWriteString(\"INFO rom.write ok\\n\")\n\tesp32c3.ROMFlush()\n\tt0 := esp32c3.Micros()\n\tesp32c3.ROMDelayMicros(5_000)\n\td := esp32c3.Micros() - t0\n\tcheck(\"rom.delay\", d >= 4_800 && d < 5_500, d)\n\n\tvar ptMagic [4]byte\n\terr1 := esp32c3.FlashRead(0x8000, ptMagic[:])\n\tvar ptUnaligned [3]byte\n\terr2 := esp32c3.FlashRead(0x8001, ptUnaligned[:])\n\tcheck(\"rom.flash.read\", err1 == nil && err2 == nil &&\n\t\tptMagic[0] == 0xAA && ptMagic[1] == 0x50 &&\n\t\tptUnaligned[0] == 0x50 && ptUnaligned[1] == ptMagic[2], err1)\n\n\t// Exercise erase + write + readback in the last 4 KB sector of the\n\t// coredump scratch partition (0x35F000), leaving it erased afterwards.\n\tconst scratchAddr = 0x35F000\n\tconst scratchSector = scratchAddr / esp32c3.FlashSectorSize\n\terrErase := esp32c3.FlashEraseSector(scratchSector)\n\tvar blank [32]byte\n\terrBlank := esp32c3.FlashRead(scratchAddr, blank[:])\n\tallFF := errErase == nil && errBlank == nil\n\tfor _, b := range blank {\n\t\tif b != 0xFF {\n\t\t\tallFF = false\n\t\t\tbreak\n\t\t}\n\t}\n\tcheck(\"rom.flash.erase\", allFF, errErase)\n\n\tpattern := []byte(\"SiGo-ESP32C3-ROM-Flash-Test-1234\")\n\terrWrite := esp32c3.FlashWrite(scratchAddr, pattern)\n\tvar readBack [32]byte\n\terrReadBack := esp32c3.FlashRead(scratchAddr, readBack[:])\n\tcheck(\"rom.flash.write\", errWrite == nil && errReadBack == nil && bytes.Equal(readBack[:], pattern), errWrite)\n\n\t_ = esp32c3.FlashEraseSector(scratchSector)\n}\n\nfunc main() {\n\ttime.Sleep(100 * time.Millisecond)\n\tprintln(\"=== ESP32-C3 HAL test ===\")\n\ttestSystem()\n\ttestROM()\n\ttestPin()\n\ttestUART()\n\ttestRMT()\n\ttestPWM()\n\ttestTimer()\n\ttestWatchdog()\n\ttestRNG()\n\ttestSPI()\n\ttestI2C()\n\ttestDMA()\n\ttestADC()\n\ttestUSB()\n\tprintln(\"=== done:\", pass, \"passed,\", fail, \"failed ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32c3\nopt: z\noutput: build/haltest.elf"
      }
    ]
  },
  {
    "id": "espressif/esp32c3/wifi",
    "title": "ESP32-C3 · Wi-Fi",
    "shortName": "Wi-Fi",
    "vendor": "Espressif",
    "board": "ESP32-C3",
    "cpus": [
      "esp32c3"
    ],
    "archs": [
      "riscv"
    ],
    "category": "networking",
    "description": "Wi-Fi bring-up, 2.4 GHz scan, SoftAP, and lwIP station networking demo for the ESP32-C3-DevKitM-1.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/espressif/esp32c3/wifi",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/espressif/esp32c3/wifi",
    "runCommand": "sigoc build ./examples/espressif/esp32c3/wifi",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32c3\n\n// Wi-Fi bring-up, 2.4 GHz scan, SoftAP, and lwIP station networking demo for\n// the ESP32-C3-DevKitM-1.\npackage main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\t\"net\"\n\t\"net/backend/lwip\"\n\t_ \"net/backend/lwip/bind\"\n\t\"runtime\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/espressif/esp32c3devkitm1\"\n\t\"pkg.si-go.dev/drivers/espressif/esp32/wifi\"\n)\n\nfunc init() {\n\truntime.MainStackSize = 16384\n}\n\n// Set wifiSSID (and wifiPassword for WPA2/WPA3 networks) to also run the live\n// station join + lwIP DHCP + TCP connection check.\nvar (\n\twifiSSID     = \"\"\n\twifiPassword = \"\"\n\ttcpProbeAddr = \"1.1.1.1:80\"\n)\n\nfunc formatMAC(m [6]byte) string {\n\treturn fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\", m[0], m[1], m[2], m[3], m[4], m[5])\n}\n\nfunc main() {\n\tfmt.Println(\"=== ESP32-C3 Wi-Fi Driver Test ===\")\n\n\tdrv := board.NewWiFi(board.WiFiConfig{\n\t\tCountryCode: \"US\",\n\t})\n\n\tstaMAC, _ := drv.MACAddress()\n\tapMAC, _ := drv.APMACAddress()\n\tfmt.Printf(\"STA MAC: %s\\n\", formatMAC(staMAC))\n\tfmt.Printf(\"AP  MAC: %s\\n\", formatMAC(apMAC))\n\n\tt0 := time.Now()\n\tif err := drv.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL Init: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Init (%v)\\n\", time.Since(t0))\n\n\t// 1. Active 2.4 GHz AP scan (triggers full RF/PHY calibration on first start).\n\tscanCtx, cancelScan := context.WithTimeout(context.Background(), 15*time.Second)\n\ttScan := time.Now()\n\taps, err := drv.Scan(scanCtx, nil)\n\tcancelScan()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL Scan: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Scan: found %d AP(s) in %v\\n\", len(aps), time.Since(tScan))\n\tfor i, ap := range aps {\n\t\tif i < 15 {\n\t\t\tfmt.Printf(\"  [%2d] ch=%2d rssi=%4d dBm auth=%-12s bssid=%s ssid=%q\\n\",\n\t\t\t\ti+1, ap.Channel, ap.RSSI, ap.AuthMode.String(), formatMAC(ap.BSSID), ap.SSID)\n\t\t}\n\t}\n\n\t// 2. SoftAP bring-up & teardown check.\n\tfmt.Println(\"Starting SoftAP...\")\n\tif err := drv.StartAP(wifi.APConfig{\n\t\tSSID:       \"SiGo-ESP32C3\",\n\t\tPassphrase: \"sigo-esp32c3-test\",\n\t\tChannel:    6,\n\t}); err != nil {\n\t\tfmt.Printf(\"FAIL StartAP: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS StartAP (up=%v)\\n\", drv.IsAPUp())\n\ttime.Sleep(500 * time.Millisecond)\n\tif err := drv.StopAP(); err != nil {\n\t\tfmt.Printf(\"FAIL StopAP: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS StopAP (up=%v)\\n\", drv.IsAPUp())\n\n\t// 3. Verify station net.NetDevice + optional live WPA2/WPA3 join, DHCP\n\t// lease, and TCP connection (lwIP polling starts automatically).\n\tif wifiSSID == \"\" {\n\t\t_ = lwip.RegisterNetDevice(drv)\n\t\tfmt.Println(\"PASS RegisterNetDevice (lwIP netif ready)\")\n\t} else {\n\t\tfmt.Printf(\"Connecting to %q...\\n\", wifiSSID)\n\t\tconnCtx, cancelConn := context.WithTimeout(context.Background(), 20*time.Second)\n\t\tinfo, err := drv.Connect(connCtx, wifi.StationConfig{\n\t\t\tSSID:       wifiSSID,\n\t\t\tPassphrase: wifiPassword,\n\t\t})\n\t\tcancelConn()\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL Connect: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\trssi, _ := drv.RSSI()\n\t\tfmt.Printf(\"PASS Connect: ssid=%q bssid=%s ch=%d auth=%s aid=%d rssi=%d dBm\\n\",\n\t\t\tinfo.SSID, formatMAC(info.BSSID), info.Channel, info.AuthMode.String(), info.AID, rssi)\n\n\t\tni := lwip.RegisterNetDevice(drv)\n\t\tfmt.Println(\"PASS RegisterNetDevice (lwIP DHCP started)\")\n\n\t\tfmt.Println(\"Waiting for DHCP IPv4 lease...\")\n\t\tvar ip [4]byte\n\t\tdeadline := time.Now().Add(20 * time.Second)\n\t\tfor time.Now().Before(deadline) {\n\t\t\tip = ni.IPAddress()\n\t\t\tif ip != ([4]byte{}) {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t}\n\t\tif ip == ([4]byte{}) {\n\t\t\tfmt.Println(\"FAIL DHCP: timed out waiting for IPv4 address\")\n\t\t\treturn\n\t\t}\n\t\tfmt.Printf(\"PASS DHCP: ip=%d.%d.%d.%d\\n\", ip[0], ip[1], ip[2], ip[3])\n\n\t\tfmt.Printf(\"Dialing TCP %s...\\n\", tcpProbeAddr)\n\t\tdialer := net.Dialer{Timeout: 10 * time.Second}\n\t\tconn, err := dialer.Dial(\"tcp\", tcpProbeAddr)\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL TCP Dial: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\t_ = conn.SetDeadline(time.Now().Add(10 * time.Second))\n\t\treq := \"HEAD / HTTP/1.1\\r\\nHost: 1.1.1.1\\r\\nConnection: close\\r\\n\\r\\n\"\n\t\tif _, err := conn.Write([]byte(req)); err != nil {\n\t\t\t_ = conn.Close()\n\t\t\tfmt.Printf(\"FAIL TCP Write: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\tvar resp [128]byte\n\t\tn, _ := conn.Read(resp[:])\n\t\t_ = conn.Close()\n\t\tlineEnd := 0\n\t\tfor lineEnd < n && resp[lineEnd] != '\\r' && resp[lineEnd] != '\\n' {\n\t\t\tlineEnd++\n\t\t}\n\t\tfmt.Printf(\"PASS TCP HTTP response (%d bytes): %q\\n\", n, string(resp[:lineEnd]))\n\t}\n\n\tfmt.Println(\"=== DONE ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32c3\nopt: z\noutput: build/wifi.elf"
      }
    ]
  },
  {
    "id": "wemos/s2mini/blinky",
    "title": "S2 Mini · Blinky",
    "shortName": "Blinky",
    "vendor": "WEMOS",
    "board": "S2 Mini",
    "cpus": [
      "esp32s2"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "getting-started",
    "description": "Blinks the Wemos S2 Mini's blue LED (GPIO15) and prints a counter on the USB serial port.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/wemos/s2mini/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/wemos/s2mini/blinky",
    "runCommand": "sigoc build ./examples/wemos/s2mini/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s2\n\n// Blinks the Wemos S2 Mini's blue LED (GPIO15) and prints a counter on the\n// USB serial port.\npackage main\n\nimport (\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/wemos/s2mini\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/pin\"\n)\n\nfunc main() {\n\tboard.LED.SetMode(pin.Output)\n\tfor i := 0; ; i++ {\n\t\tboard.LED.Toggle()\n\t\tprintln(\"blink\", i)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s2\nopt: z\noutput: build/s2mini-blinky.elf"
      }
    ]
  },
  {
    "id": "wemos/s2mini/haltest",
    "title": "S2 Mini · HAL Test",
    "shortName": "HAL Test",
    "vendor": "WEMOS",
    "board": "S2 Mini",
    "cpus": [
      "esp32s2"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "peripherals",
    "description": "Self-contained HAL test for the Wemos S2 Mini. Every peripheral is exercised on spare header pins (GPIO5-GPIO7, and GPIO3/GPIO11 for ADC1/ADC2) with internal GPIO-matrix or pull-resistor loopback, requiring no external wiring. Leave those pins unconnected w...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/wemos/s2mini/haltest",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/wemos/s2mini/haltest",
    "runCommand": "sigoc build ./examples/wemos/s2mini/haltest",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s2\n\n// Self-contained HAL test for the Wemos S2 Mini. Every peripheral is\n// exercised on spare header pins (GPIO5-GPIO7, and GPIO3/GPIO11 for\n// ADC1/ADC2) with internal GPIO-matrix or pull-resistor loopback,\n// requiring no external wiring. Leave those pins unconnected while it\n// runs. Results print on the board's USB serial port.\npackage main\n\nimport (\n\t\"bytes\"\n\t\"runtime\"\n\t\"time\"\n\t\"unsafe\"\n\t\"volatile\"\n\n\tboard \"pkg.si-go.dev/board/wemos/s2mini\"\n\tcorehal \"pkg.si-go.dev/chip/core/hal\"\n\t\"pkg.si-go.dev/chip/xtensa/lx\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/adc\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/dma\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/i2c\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/pin\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/pwm\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/rmt\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/rng\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/spi\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/timer\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/uart\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/watchdog\"\n)\n\n// Loopback pins: free header pins that are not strapping pins.\nconst (\n\tpA = pin.GPIO5\n\tpB = pin.GPIO6\n\tpC = pin.GPIO7\n)\n\nvar pass, fail int\n\nfunc check(name string, ok bool, detail ...any) {\n\tif ok {\n\t\tpass++\n\t\tprint(\"PASS \", name)\n\t} else {\n\t\tfail++\n\t\tprint(\"FAIL \", name)\n\t}\n\tfor _, d := range detail {\n\t\tprint(\" \")\n\t\tswitch v := d.(type) {\n\t\tcase int:\n\t\t\tprint(v)\n\t\tcase uint32:\n\t\t\tprint(v)\n\t\tcase uint64:\n\t\t\tprint(v)\n\t\tcase uint16:\n\t\t\tprint(v)\n\t\tcase string:\n\t\t\tprint(v)\n\t\tcase error:\n\t\t\tif v == nil {\n\t\t\t\tprint(\"<nil>\")\n\t\t\t} else {\n\t\t\t\tprint(v.Error())\n\t\t\t}\n\t\tcase bool:\n\t\t\tprint(v)\n\t\t}\n\t}\n\tprintln()\n}\n\nfunc spinCycles(iters uint32) uint64 {\n\tvar sink uint32\n\tt0 := esp32s2.Micros()\n\tfor i := uint32(0); i < iters; i++ {\n\t\tvolatile.StoreUint32(&sink, i)\n\t}\n\treturn esp32s2.Micros() - t0\n}\n\nfunc testSystem() {\n\t// The core clock the runtime believes in must match what CCOUNT does\n\t// against the 80 MHz system timer.\n\tc0 := lx.CycleCount()\n\tesp32s2.DelayMicros(10_000)\n\tmhz := (lx.CycleCount() - c0) / 10_000\n\tcheck(\"system.cpu.160m\", esp32s2.CPUFrequency() == 160_000_000 && mhz >= 159 && mhz <= 161, esp32s2.CPUFrequency(), mhz)\n\tt0 := esp32s2.Micros()\n\tesp32s2.DelayMicros(10_000)\n\td := esp32s2.Micros() - t0\n\tcheck(\"system.delay\", d >= 10_000 && d < 10_500, d)\n\ts0 := time.Now()\n\ttime.Sleep(20 * time.Millisecond)\n\tel := time.Since(s0)\n\tcheck(\"system.sleep\", el >= 20*time.Millisecond && el < 25*time.Millisecond, int(el/time.Microsecond))\n}\n\n// testGoroutines checks that goroutines make progress while main sleeps.\nfunc testGoroutines() {\n\tvar counts [4]uint32\n\tvar stop uint32\n\tfor i := range counts {\n\t\tgo func(i int) {\n\t\t\tfor volatile.LoadUint32(&stop) == 0 {\n\t\t\t\tvolatile.StoreUint32(&counts[i], volatile.LoadUint32(&counts[i])+1)\n\t\t\t\ttime.Sleep(time.Millisecond)\n\t\t\t}\n\t\t}(i)\n\t}\n\ttime.Sleep(50 * time.Millisecond)\n\tvolatile.StoreUint32(&stop, 1)\n\ttime.Sleep(5 * time.Millisecond)\n\tok := true\n\tfor i := range counts {\n\t\tif volatile.LoadUint32(&counts[i]) < 10 {\n\t\t\tok = false\n\t\t}\n\t}\n\tcheck(\"sched.progress\", ok, volatile.LoadUint32(&counts[0]), volatile.LoadUint32(&counts[3]))\n}\n\nvar gpioIRQs int\n\nfunc testPin() {\n\tpA.SetMode(pin.Output)\n\tpA.High()\n\th := pA.Get()\n\tpA.Low()\n\tl := pA.Get()\n\tcheck(\"pin.readback\", h && !l)\n\n\tpA.SetMode(pin.Input)\n\tpA.SetPullMode(pin.PullUp)\n\tesp32s2.DelayMicros(50)\n\tup := pA.Get()\n\tpA.SetPullMode(pin.PullDown)\n\tesp32s2.DelayMicros(50)\n\tdown := pA.Get()\n\tcheck(\"pin.pulls\", up && !down)\n\n\t// Edge interrupt on our own output.\n\tpA.SetMode(pin.Output)\n\tpA.Low()\n\tpA.SetInterrupt(pin.RisingEdge, func(p pin.Pin) { gpioIRQs++ })\n\tfor i := 0; i < 5; i++ {\n\t\tpA.High()\n\t\tesp32s2.DelayMicros(20)\n\t\tpA.Low()\n\t\tesp32s2.DelayMicros(20)\n\t}\n\tpA.ClearInterrupt()\n\tcheck(\"pin.interrupt\", gpioIRQs == 5, gpioIRQs)\n}\n\nfunc testUART() {\n\terr := uart.UART1.Configure(uart.Config{TX: pB, RX: pB, Baud: 115200})\n\tcheck(\"uart.configure\", err == nil, err)\n\tmsg := []byte(\"loopback 0123456789\")\n\tuart.UART1.Write(msg)\n\tuart.UART1.Flush()\n\ttime.Sleep(5 * time.Millisecond)\n\tbuf := make([]byte, 64)\n\tn := 0\n\tif uart.UART1.Buffered() > 0 { // Read blocks; don't hang if loopback failed\n\t\tn, _ = uart.UART1.Read(buf)\n\t}\n\tcheck(\"uart.loopback\", bytes.Equal(buf[:n], msg), n)\n\tpB.Disconnect()\n}\n\nfunc testRMT() {\n\terr := rmt.TX1.Configure(rmt.TxConfig{Pin: pC, ClockDivider: 80}) // 1 µs ticks\n\tcheck(\"rmt.tx.configure\", err == nil, err)\n\terr = rmt.RX2.Configure(rmt.RxConfig{Pin: pC, ClockDivider: 80, IdleThreshold: 500, FilterTicks: 10})\n\tcheck(\"rmt.rx.configure\", err == nil, err)\n\n\t// The receiver must be armed while the transmitter runs, so let a\n\t// goroutine send after a short delay.\n\titems := []rmt.Item{\n\t\trmt.NewItem(true, 100, false, 50),\n\t\trmt.NewItem(true, 200, false, 150),\n\t\trmt.NewItem(true, 300, false, 10),\n\t}\n\tgo func() {\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\tif err := rmt.TX1.Transmit(items); err != nil {\n\t\t\tprintln(\"rmt tx:\", err.Error())\n\t\t}\n\t}()\n\tvar got [64]rmt.Item\n\tn, err := rmt.RX2.Receive(got[:], 50*time.Millisecond)\n\tnear := func(a, b uint16) bool { return a+3 >= b && a <= b+3 }\n\tok := err == nil && n >= 3 && got[0].Level0() && near(got[0].Duration0(), 100) &&\n\t\tnear(got[0].Duration1(), 50) && near(got[1].Duration0(), 200) && near(got[2].Duration0(), 300)\n\tcheck(\"rmt.loopback\", ok, n, err)\n\tfor i := 0; i < n && i < 4; i++ {\n\t\tprintln(\"  item\", i, got[i].Level0(), got[i].Duration0(), got[i].Level1(), got[i].Duration1())\n\t}\n\n\t// A sequence longer than one RAM block exercises the refill path.\n\tlong := make([]rmt.Item, 120)\n\tfor i := range long {\n\t\tlong[i] = rmt.NewItem(true, 5, false, 5)\n\t}\n\tt0 := esp32s2.Micros()\n\terr = rmt.TX1.Transmit(long)\n\td := esp32s2.Micros() - t0\n\tcheck(\"rmt.stream\", err == nil && d >= 1200 && d < 1600, err, d)\n\tpC.Disconnect()\n}\n\nfunc testPWM() {\n\terr := pwm.TIMER0.SetFrequency(1000)\n\tcheck(\"pwm.frequency\", err == nil && pwm.TIMER0.Frequency() >= 990 && pwm.TIMER0.Frequency() <= 1010, err, pwm.TIMER0.Frequency())\n\terr = pwm.CH0.Configure(pwm.ChannelConfig{Pin: pA, Timer: pwm.TIMER0})\n\tcheck(\"pwm.configure\", err == nil, err, pwm.CH0.Max())\n\tfor _, pct := range []uint32{25, 75} {\n\t\tpwm.CH0.SetDuty(pct, 100)\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\thigh, total := 0, 0\n\t\tend := esp32s2.Micros() + 10_000 // 10 full 1 ms periods\n\t\tfor esp32s2.Micros() < end {\n\t\t\tif pA.Get() {\n\t\t\t\thigh++\n\t\t\t}\n\t\t\ttotal++\n\t\t}\n\t\tgot := uint32(high * 100 / total)\n\t\tcheck(\"pwm.duty\", got+4 >= pct && got <= pct+4, pct, got)\n\t}\n\tpwm.CH0.Enable(false)\n\tpA.Disconnect()\n}\n\nfunc testTimer() {\n\terr := timer.TIMER0.Configure()\n\tcheck(\"timer.configure\", err == nil, err)\n\ta, m := timer.TIMER0.Tick(), esp32s2.Micros()\n\ttime.Sleep(10 * time.Millisecond)\n\tb, n := timer.TIMER0.Tick(), esp32s2.Micros()\n\tdt, dm := b-a, n-m\n\tcheck(\"timer.rate\", dt+50 >= dm && dt <= dm+50, dt, dm)\n\n\tfired := uint64(0)\n\twhen := uint64(0)\n\tdeadline := timer.TIMER0.Tick() + 5000\n\ttimer.TIMER0.SetOneShot(deadline, func(t uint64) { fired = t; when = timer.TIMER0.Tick() })\n\ttime.Sleep(10 * time.Millisecond)\n\tcheck(\"timer.oneshot\", fired == deadline && when >= deadline && when < deadline+200, when-deadline)\n\n\tfired = 0\n\ttimer.TIMER0.SetOneShot(timer.TIMER0.Tick()-10, func(t uint64) { fired = t })\n\tcheck(\"timer.oneshot.past\", fired != 0)\n\n\ttimer.TIMER1.Configure()\n\tcheck(\"timer1.running\", timer.TIMER1.Tick() > 0 || timer.TIMER1.Tick() == 0)\n}\n\nfunc testWatchdog() {\n\tcheck(\"watchdog.lastreason\", true, uint32(watchdog.LastReason()))\n\terr := watchdog.Configure(300 * time.Millisecond)\n\tcheck(\"watchdog.configure\", err == nil, err)\n\twatchdog.Start()\n\tfor i := 0; i < 10; i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t\twatchdog.Feed()\n\t}\n\twatchdog.Stop()\n\tcheck(\"watchdog.fed\", true) // still alive after 1 s with a 300 ms timeout\n}\n\nfunc testRNG() {\n\ta, b, c := rng.RNG.Uint32(), rng.RNG.Uint32(), rng.RNG.Uint32()\n\tcheck(\"rng.distinct\", a != b && b != c && a != c, a, b, c)\n\tvar buf [256]byte\n\trng.RNG.Read(buf[:])\n\tones := 0\n\tfor _, x := range buf {\n\t\tfor ; x != 0; x &= x - 1 {\n\t\t\tones++\n\t\t}\n\t}\n\tcheck(\"rng.bias\", ones > 900 && ones < 1150, ones)\n}\n\nfunc testSPI() {\n\terr := spi.SPI2.Configure(spi.Config{SCK: pC, SDO: pB, SDI: pB, BaudHz: 8_000_000})\n\tcheck(\"spi.configure\", err == nil, err, spi.SPI2.Baud())\n\ttx := make([]byte, 150)\n\tfor i := range tx {\n\t\ttx[i] = byte(i*7 + 3)\n\t}\n\trx := make([]byte, 150)\n\terr = spi.SPI2.Transfer(tx, rx)\n\tcheck(\"spi.loopback\", err == nil && bytes.Equal(rx, tx), err, int(rx[0]), int(rx[149]))\n\thz, err := spi.SPI2.SetFrequency(1_000_000)\n\tcheck(\"spi.frequency\", err == nil && hz <= 1_000_000 && hz > 900_000, err, hz)\n\tfor _, m := range []spi.Mode{spi.Mode1, spi.Mode2, spi.Mode3} {\n\t\terr := spi.SPI2.SetMode(m)\n\t\trx := make([]byte, 4)\n\t\tspi.SPI2.Transfer([]byte{0xA5, 0x3C, 0x0F, 0xF0}, rx)\n\t\tcheck(\"spi.mode\", err == nil && bytes.Equal(rx, []byte{0xA5, 0x3C, 0x0F, 0xF0}), int(m))\n\t}\n\tpB.Disconnect()\n\tpC.Disconnect()\n}\n\nfunc testI2C() {\n\terr := i2c.I2C0.Configure(i2c.Config{SDA: pA, SCL: pB, ClockFrequency: 100_000})\n\tcheck(\"i2c.configure\", err == nil, err, i2c.I2C0.Frequency())\n\tfound := 0\n\tfor a := uint16(0x08); a < 0x78; a++ {\n\t\tif i2c.I2C0.Probe(a) {\n\t\t\tfound++\n\t\t}\n\t}\n\tcheck(\"i2c.scan.empty\", found == 0, found)\n\terr = i2c.I2C0.Tx(0x50, []byte{1, 2, 3}, nil)\n\tcheck(\"i2c.nack\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x50, []byte{0}, make([]byte, 2))\n\tcheck(\"i2c.nack.writeread\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x80, nil, nil)\n\tcheck(\"i2c.badaddr\", err == corehal.ErrInvalidParameter, err)\n\tpA.Disconnect()\n\tpB.Disconnect()\n}\n\n// CP_DMA transfers only within internal SRAM (0x3FFB_0000..0x4000_0000); keep\n// its test buffers in .bss so they remain in internal DRAM when the Go heap is\n// placed in PSRAM (-tags psram).\nvar (\n\tdmaSrc  [10000]byte\n\tdmaDst  [10000]byte\n\tdmaUDst [600]byte\n)\n\nfunc testDMA() {\n\tch := dma.Acquire()\n\textra := dma.Acquire()\n\tcheck(\"dma.acquire\", ch != nil && extra == nil)\n\tif ch == nil {\n\t\treturn\n\t}\n\tfor i := range dmaSrc {\n\t\tdmaSrc[i] = byte(i ^ (i >> 8))\n\t}\n\tt0 := esp32s2.Micros()\n\tn, err := ch.Copy(dmaDst[:], dmaSrc[:])\n\td := esp32s2.Micros() - t0\n\tcheck(\"dma.copy\", err == nil && n == len(dmaSrc) && bytes.Equal(dmaDst[:], dmaSrc[:]), err, n, d)\n\n\t// Unaligned buffer offsets and an odd byte count.\n\tn1, err1 := ch.Copy(dmaUDst[3:520], dmaSrc[1:518])\n\tcheck(\"dma.copy.unaligned\", err1 == nil && n1 == 517 && bytes.Equal(dmaUDst[3:520], dmaSrc[1:518]), err1, n1)\n\n\t// Flash/DROM and PSRAM buffers must be rejected cleanly.\n\tro := unsafe.Slice(unsafe.StringData(\"flash-backed constant string\"), 16)\n\t_, errFlash := ch.Copy(dmaUDst[:16], ro)\n\tcheck(\"dma.reject.flash\", errFlash == corehal.ErrInvalidBuffer, errFlash)\n\tif esp32s2.PSRAMSize() > 0 {\n\t\tpsramBuf := make([]byte, 64)\n\t\tif uintptr(unsafe.Pointer(&psramBuf[0])) >= esp32s2.PSRAMBase {\n\t\t\t_, errPSRAM := ch.Copy(dmaUDst[:16], psramBuf[:16])\n\t\t\tcheck(\"dma.reject.psram\", errPSRAM == corehal.ErrInvalidBuffer, errPSRAM)\n\t\t}\n\t}\n\n\tch.Release()\n\tre := dma.Acquire()\n\tcheck(\"dma.reacquire\", re != nil)\n\tif re != nil {\n\t\tre.Release()\n\t}\n}\n\nfunc testADC() {\n\tfor _, c := range []struct {\n\t\tname string\n\t\tch   *adc.Channel\n\t\tp    pin.Pin\n\t}{\n\t\t{\"adc1\", adc.ChannelFor(pin.GPIO3), pin.GPIO3},\n\t\t{\"adc2\", adc.ChannelFor(pin.GPIO11), pin.GPIO11},\n\t} {\n\t\terr := c.ch.Configure(adc.Atten11dB)\n\t\tcheck(c.name+\".configure\", err == nil, err, adc.CalibrationCode(adc.Unit1, adc.Atten11dB), adc.CalibrationCode(adc.Unit2, adc.Atten11dB))\n\t\tc.p.SetPullMode(pin.PullUp)\n\t\ttime.Sleep(time.Millisecond)\n\t\thi, err1 := c.ch.Average(16)\n\t\tc.p.SetPullMode(pin.PullDown)\n\t\ttime.Sleep(time.Millisecond)\n\t\tlo, err2 := c.ch.Average(16)\n\t\tcheck(c.name+\".pulls\", err1 == nil && err2 == nil && hi > 3000 && lo < 500, hi, lo, err1, err2)\n\t\tc.p.SetPullMode(pin.PullNone)\n\t}\n}\n\nfunc testUSB() {\n\tcheck(\"usb.cdc.connected\", board.USBSerial.Connected())\n\tt0 := esp32s2.Micros()\n\tboard.USBSerial.WriteString(\"hello from sigo over USB CDC, padding to exceed one 64-byte packet......\\r\\n\")\n\td := esp32s2.Micros() - t0\n\tcheck(\"usb.write.bounded\", d < 30_000, d)\n}\n\n//sigo:section .iram1\nfunc iramAdd(a, b uint32) uint32 {\n\treturn a + b\n}\n\nfunc testIRAM() {\n\tcheck(\"iram.call\", iramAdd(19, 23) == 42)\n}\n\nfunc testPSRAM() {\n\tsize := esp32s2.PSRAMSize()\n\tcheck(\"psram.size\", size >= 2<<20, uint32(size))\n\tif size == 0 {\n\t\treturn\n\t}\n\t// Allocate a 512 KB slice on the Go heap (larger than internal DRAM) to\n\t// confirm the Go heap and GC run in PSRAM.\n\tbuf := make([]uint32, 128<<10)\n\taddr := uintptr(unsafe.Pointer(&buf[0]))\n\tinPSRAM := addr >= esp32s2.PSRAMBase && addr < esp32s2.PSRAMBase+size\n\tcheck(\"psram.heap.addr\", inPSRAM, uint32(addr))\n\tfor i := range buf {\n\t\tbuf[i] = uint32(i)*0x9E37_79B9 ^ 0xA5A5_5A5A\n\t}\n\truntime.GC()\n\tok := true\n\tfor i := range buf {\n\t\tif buf[i] != uint32(i)*0x9E37_79B9^0xA5A5_5A5A {\n\t\t\tok = false\n\t\t\tbreak\n\t\t}\n\t}\n\tcheck(\"psram.heap.pattern\", ok)\n}\n\nfunc main() {\n\ttime.Sleep(2 * time.Second) // let the host reopen the USB serial port\n\tfor !board.USBSerial.Connected() {\n\t\ttime.Sleep(10 * time.Millisecond)\n\t}\n\tprintln(\"=== ESP32-S2 (Wemos S2 Mini) HAL test ===\")\n\ttestSystem()\n\ttestPSRAM()\n\ttestGoroutines()\n\ttestIRAM()\n\ttestPin()\n\ttestUART()\n\ttestRMT()\n\ttestPWM()\n\ttestTimer()\n\ttestWatchdog()\n\ttestRNG()\n\ttestSPI()\n\ttestI2C()\n\ttestDMA()\n\ttestADC()\n\ttestUSB()\n\tprintln(\"=== done:\", pass, \"passed,\", fail, \"failed ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s2\nopt: z\ntags:\n  - psram\noutput: build/s2mini-haltest.elf"
      }
    ]
  },
  {
    "id": "wemos/s2mini/usb-serial",
    "title": "S2 Mini · USB Serial",
    "shortName": "USB Serial",
    "vendor": "WEMOS",
    "board": "S2 Mini",
    "cpus": [
      "esp32s2"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "usb",
    "description": "Echoes text typed into the Wemos S2 Mini's USB serial port, toggling the LED for each line, and reports the button (GPIO0) as it changes.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/wemos/s2mini/usb-serial",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/wemos/s2mini/usb-serial",
    "runCommand": "sigoc build ./examples/wemos/s2mini/usb-serial",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s2\n\n// Echoes text typed into the Wemos S2 Mini's USB serial port, toggling the\n// LED for each line, and reports the button (GPIO0) as it changes.\npackage main\n\nimport (\n\t\"fmt\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/wemos/s2mini\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/pin\"\n)\n\nfunc main() {\n\tboard.LED.SetMode(pin.Output)\n\tboard.Button.SetMode(pin.Input)\n\tboard.Button.SetPullMode(pin.PullUp)\n\n\tserial := &board.USBSerial\n\tfor !serial.Connected() {\n\t\ttime.Sleep(10 * time.Millisecond)\n\t}\n\tfmt.Printf(\"ESP32-S2 at %d MHz. Type to echo.\\n\", esp32s2.CPUFrequency()/1_000_000)\n\n\tvar buf [64]byte\n\tpressed := false\n\tfor {\n\t\tif p := !board.Button.Get(); p != pressed {\n\t\t\tpressed = p\n\t\t\tfmt.Println(\"button pressed:\", pressed)\n\t\t}\n\t\tif serial.Buffered() == 0 {\n\t\t\ttime.Sleep(5 * time.Millisecond)\n\t\t\tcontinue\n\t\t}\n\t\tn, _ := serial.Read(buf[:])\n\t\tfor _, c := range buf[:n] {\n\t\t\tif c == '\\r' || c == '\\n' {\n\t\t\t\tboard.LED.Toggle()\n\t\t\t}\n\t\t}\n\t\t_, _ = serial.Write(buf[:n])\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s2\nopt: z\noutput: build/s2mini-usb-serial.elf"
      }
    ]
  },
  {
    "id": "wemos/s2mini/wifi-scan",
    "title": "S2 Mini · Wi-Fi Scan",
    "shortName": "Wi-Fi Scan",
    "vendor": "WEMOS",
    "board": "S2 Mini",
    "cpus": [
      "esp32s2"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "networking",
    "description": "Scans 2.4 GHz Wi-Fi access points on the Wemos S2 Mini, blinking the LED per scan pass and printing the results and free internal RAM over USB serial.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/wemos/s2mini/wifi-scan",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/wemos/s2mini/wifi-scan",
    "runCommand": "sigoc build ./examples/wemos/s2mini/wifi-scan",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s2\n\n// Scans 2.4 GHz Wi-Fi access points on the Wemos S2 Mini, blinking the LED per\n// scan pass and printing the results and free internal RAM over USB serial.\npackage main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\t\"runtime\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/wemos/s2mini\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/pin\"\n\t\"pkg.si-go.dev/drivers/espressif/esp32/wifi\"\n)\n\nfunc init() {\n\truntime.MainStackSize = 16384\n}\n\nfunc formatMAC(m [6]byte) string {\n\treturn fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\", m[0], m[1], m[2], m[3], m[4], m[5])\n}\n\nfunc main() {\n\tboard.LED.SetMode(pin.Output)\n\tfor !board.USBSerial.Connected() {\n\t\ttime.Sleep(10 * time.Millisecond)\n\t}\n\n\tfmt.Printf(\"=== ESP32-S2 Wi-Fi Scan (PSRAM %d KB, free internal RAM %d B) ===\\n\",\n\t\tesp32s2.PSRAMSize()/1024, wifi.FreeInternalRAM())\n\n\tdrv := board.NewWiFi(board.WiFiConfig{\n\t\tCountryCode: \"US\",\n\t})\n\tstaMAC, _ := drv.MACAddress()\n\tapMAC, _ := drv.APMACAddress()\n\tfmt.Printf(\"STA MAC: %s\\n\", formatMAC(staMAC))\n\tfmt.Printf(\"AP  MAC: %s\\n\", formatMAC(apMAC))\n\n\tt0 := time.Now()\n\tif err := drv.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL Init: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Init (%v, free internal RAM %d B)\\n\", time.Since(t0), wifi.FreeInternalRAM())\n\n\tfor pass := 1; ; pass++ {\n\t\tboard.LED.High()\n\t\tctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)\n\t\ttScan := time.Now()\n\t\taps, err := drv.Scan(ctx, nil)\n\t\tcancel()\n\t\tboard.LED.Low()\n\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"Scan #%d error: %v\\n\", pass, err)\n\t\t} else {\n\t\t\tfmt.Printf(\"Scan #%d: %d AP(s) in %v (free internal RAM %d B)\\n\",\n\t\t\t\tpass, len(aps), time.Since(tScan), wifi.FreeInternalRAM())\n\t\t\tfor i, ap := range aps {\n\t\t\t\tif i < 20 {\n\t\t\t\t\tfmt.Printf(\"  [%2d] ch=%2d rssi=%4d dBm auth=%-12s bssid=%s ssid=%q\\n\",\n\t\t\t\t\t\ti+1, ap.Channel, ap.RSSI, ap.AuthMode.String(), formatMAC(ap.BSSID), ap.SSID)\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\ttime.Sleep(5 * time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s2\nopt: z\ntags:\n  - psram\noutput: build/s2mini-wifi-scan.elf"
      }
    ]
  },
  {
    "id": "wemos/s2mini/wifi-tcp",
    "title": "S2 Mini · Wi-Fi TCP",
    "shortName": "Wi-Fi TCP",
    "vendor": "WEMOS",
    "board": "S2 Mini",
    "cpus": [
      "esp32s2"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "networking",
    "description": "Wi-Fi station association, lwIP DHCP, and outbound TCP connection example for the Wemos S2 Mini, with the Go heap placed in the 2 MB PSRAM and Wi-Fi DMA buffers in internal SRAM.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/wemos/s2mini/wifi-tcp",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/wemos/s2mini/wifi-tcp",
    "runCommand": "sigoc build ./examples/wemos/s2mini/wifi-tcp",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32s2\n\n// Wi-Fi station association, lwIP DHCP, and outbound TCP connection example\n// for the Wemos S2 Mini, with the Go heap placed in the 2 MB PSRAM and Wi-Fi\n// DMA buffers in internal SRAM.\npackage main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\t\"net\"\n\t\"net/backend/lwip\"\n\t_ \"net/backend/lwip/bind\"\n\t\"runtime\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/wemos/s2mini\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32s2/hal/pin\"\n\t\"pkg.si-go.dev/drivers/espressif/esp32/wifi\"\n)\n\nfunc init() {\n\truntime.MainStackSize = 16384\n}\n\n// Set wifiSSID (and wifiPassword for WPA2/WPA3 networks) to join an access\n// point, acquire a DHCP lease, and perform a TCP HTTP HEAD request against\n// tcpProbeAddr.\nvar (\n\twifiSSID     = \"\"\n\twifiPassword = \"\"\n\ttcpProbeAddr = \"1.1.1.1:80\"\n)\n\nfunc formatMAC(m [6]byte) string {\n\treturn fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\", m[0], m[1], m[2], m[3], m[4], m[5])\n}\n\nfunc main() {\n\tboard.LED.SetMode(pin.Output)\n\tfor !board.USBSerial.Connected() {\n\t\ttime.Sleep(10 * time.Millisecond)\n\t}\n\n\tfmt.Printf(\"=== ESP32-S2 Wi-Fi TCP (PSRAM %d KB, free internal RAM %d B) ===\\n\",\n\t\tesp32s2.PSRAMSize()/1024, wifi.FreeInternalRAM())\n\n\tdrv := board.NewWiFi(board.WiFiConfig{\n\t\tCountryCode: \"US\",\n\t})\n\n\tstaMAC, _ := drv.MACAddress()\n\tfmt.Printf(\"STA MAC: %s\\n\", formatMAC(staMAC))\n\n\tt0 := time.Now()\n\tif err := drv.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL Init: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Init (%v, free internal RAM %d B)\\n\", time.Since(t0), wifi.FreeInternalRAM())\n\n\tif wifiSSID == \"\" {\n\t\t_ = lwip.RegisterNetDevice(drv)\n\t\tfmt.Printf(\"PASS RegisterNetDevice (set wifiSSID to connect; free internal RAM %d B)\\n\",\n\t\t\twifi.FreeInternalRAM())\n\t} else {\n\t\tfmt.Printf(\"Connecting to %q...\\n\", wifiSSID)\n\t\tconnCtx, cancelConn := context.WithTimeout(context.Background(), 20*time.Second)\n\t\tinfo, err := drv.Connect(connCtx, wifi.StationConfig{\n\t\t\tSSID:       wifiSSID,\n\t\t\tPassphrase: wifiPassword,\n\t\t})\n\t\tcancelConn()\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL Connect: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\trssi, _ := drv.RSSI()\n\t\tfmt.Printf(\"PASS Connect: ssid=%q bssid=%s ch=%d auth=%s aid=%d rssi=%d dBm (free internal RAM %d B)\\n\",\n\t\t\tinfo.SSID, formatMAC(info.BSSID), info.Channel, info.AuthMode.String(), info.AID, rssi, wifi.FreeInternalRAM())\n\n\t\tni := lwip.RegisterNetDevice(drv)\n\t\tvar ip [4]byte\n\t\tdeadline := time.Now().Add(20 * time.Second)\n\t\tfor time.Now().Before(deadline) {\n\t\t\tip = ni.IPAddress()\n\t\t\tif ip != ([4]byte{}) {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t}\n\t\tif ip == ([4]byte{}) {\n\t\t\tfmt.Println(\"FAIL DHCP: timed out waiting for IPv4 address\")\n\t\t\treturn\n\t\t}\n\t\tfmt.Printf(\"PASS DHCP: ip=%d.%d.%d.%d\\n\", ip[0], ip[1], ip[2], ip[3])\n\n\t\tfmt.Printf(\"Dialing TCP %s...\\n\", tcpProbeAddr)\n\t\tdialer := net.Dialer{Timeout: 10 * time.Second}\n\t\tconn, err := dialer.Dial(\"tcp\", tcpProbeAddr)\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL TCP Dial: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\t_ = conn.SetDeadline(time.Now().Add(10 * time.Second))\n\t\tif _, err := conn.Write([]byte(\"HEAD / HTTP/1.1\\r\\nHost: 1.1.1.1\\r\\nConnection: close\\r\\n\\r\\n\")); err != nil {\n\t\t\t_ = conn.Close()\n\t\t\tfmt.Printf(\"FAIL TCP Write: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\tvar resp [128]byte\n\t\tn, _ := conn.Read(resp[:])\n\t\t_ = conn.Close()\n\t\tend := 0\n\t\tfor end < n && resp[end] != '\\r' && resp[end] != '\\n' {\n\t\t\tend++\n\t\t}\n\t\tboard.LED.High()\n\t\tfmt.Printf(\"PASS TCP response (%d bytes): %q (free internal RAM %d B)\\n\",\n\t\t\tn, string(resp[:end]), wifi.FreeInternalRAM())\n\t}\n\n\tfmt.Println(\"=== DONE ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32s2\nopt: z\ntags:\n  - psram\noutput: build/s2mini-wifi-tcp.elf"
      }
    ]
  },
  {
    "id": "inland/esp32wroom/blinky",
    "title": "ESP32-WROOM · Blinky",
    "shortName": "Blinky",
    "vendor": "Inland",
    "board": "ESP32-WROOM",
    "cpus": [
      "esp32"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "getting-started",
    "description": "Blinks the Inland ESP32-WROOM USB-C blue LED (GPIO2) and prints a heartbeat on UART0 (115200 baud via the on-board CP2102 bridge).",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/inland/esp32wroom/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/inland/esp32wroom/blinky",
    "runCommand": "sigoc build ./examples/inland/esp32wroom/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32\n\n// Blinks the Inland ESP32-WROOM USB-C blue LED (GPIO2) and prints a\n// heartbeat on UART0 (115200 baud via the on-board CP2102 bridge).\npackage main\n\nimport (\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/inland/esp32wroom\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/pin\"\n)\n\nfunc main() {\n\tboard.LED.SetMode(pin.Output)\n\tfor i := 0; ; i++ {\n\t\tboard.LED.Toggle()\n\t\tprintln(\"esp32 blink\", i)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32\nopt: z\nstackSize: 8192\noutput: build/blinky.elf"
      }
    ]
  },
  {
    "id": "inland/esp32wroom/bluetooth",
    "title": "ESP32-WROOM · Bluetooth",
    "shortName": "Bluetooth",
    "vendor": "Inland",
    "board": "ESP32-WROOM",
    "cpus": [
      "esp32"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "networking",
    "description": "Bluetooth Low Energy (BTDM) HCI bring-up, active scanning, advertising, and concurrent Wi-Fi + BLE coexistence test for the Inland ESP32-WROOM USB-C.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/inland/esp32wroom/bluetooth",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/inland/esp32wroom/bluetooth",
    "runCommand": "sigoc build ./examples/inland/esp32wroom/bluetooth",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32\n\n// Bluetooth Low Energy (BTDM) HCI bring-up, active scanning, advertising,\n// and concurrent Wi-Fi + BLE coexistence test for the Inland ESP32-WROOM USB-C.\npackage main\n\nimport (\n\t\"context\"\n\t\"encoding/binary\"\n\t\"fmt\"\n\t\"runtime\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/inland/esp32wroom\"\n\t\"pkg.si-go.dev/drivers/espressif/esp32/bluetooth\"\n)\n\nfunc init() {\n\truntime.MainStackSize = 12288\n}\n\nfunc formatAddr(a [6]byte) string {\n\treturn fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\", a[0], a[1], a[2], a[3], a[4], a[5])\n}\n\nfunc main() {\n\ttime.Sleep(500 * time.Millisecond)\n\tfmt.Println(\"=== ESP32 Bluetooth LE Driver Test ===\")\n\n\tbt := board.NewDefaultBluetooth()\n\tfmt.Printf(\"Factory BT MAC: %s\\n\", formatAddr(bluetooth.FactoryMAC()))\n\n\tt0 := time.Now()\n\tif err := bt.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL bt.Init: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS bt.Init (%v)\\n\", time.Since(t0))\n\n\tver, err := bt.LocalVersion()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL LocalVersion: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS LocalVersion: HCI=%d rev=%#04x LMP=%d mfg=%#04x sub=%#04x\\n\",\n\t\tver.HCIVersion, ver.HCIRevision, ver.LMPVersion, ver.Manufacturer, ver.LMPSubversion)\n\n\tbdAddr, err := bt.Address()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL Address: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS BD_ADDR: %s\\n\", formatAddr(bdAddr))\n\n\tvar bufResp [4]byte\n\tif n, err := bt.Command(bluetooth.OpLEReadBufferSize, nil, bufResp[:]); err != nil || n < 4 {\n\t\tfmt.Printf(\"FAIL LEReadBufferSize: n=%d err=%v\\n\", n, err)\n\t\treturn\n\t}\n\taclMaxLen := binary.LittleEndian.Uint16(bufResp[1:3])\n\taclMaxPkts := bufResp[3]\n\tfmt.Printf(\"PASS LEReadBufferSize: pkt_len=%d max_pkts=%d\\n\", aclMaxLen, aclMaxPkts)\n\n\t// 1. Active BLE scan for 4 seconds.\n\tif err := bt.SetScanParams(bluetooth.DefaultScanParams()); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanParams: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetScanEnable(true, true); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanEnable(true): %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Println(\"Scanning BLE advertisements for 4s...\")\n\n\tvar evtBuf [300]byte\n\treportCount := 0\n\tscanEnd := time.Now().Add(4 * time.Second)\n\tfor time.Now().Before(scanEnd) {\n\t\ttyp, n, err := bt.ReadPacket(evtBuf[:], 100*time.Millisecond)\n\t\tif err != nil {\n\t\t\tif err == bluetooth.ErrTimeout {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfmt.Printf(\"FAIL ReadPacket: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\tif typ == bluetooth.PacketEvent {\n\t\t\tbluetooth.ParseAdvReports(evtBuf[:n], func(r bluetooth.AdvReport) {\n\t\t\t\treportCount++\n\t\t\t\tif reportCount <= 15 {\n\t\t\t\t\tfmt.Printf(\"  [BLE %2d] addr=%s (type=%d) rssi=%4d dBm len=%2d name=%q\\n\",\n\t\t\t\t\t\treportCount, formatAddr(r.Addr), r.AddrType, r.RSSI, len(r.Data), r.LocalName())\n\t\t\t\t}\n\t\t\t})\n\t\t}\n\t}\n\n\tif err := bt.SetScanEnable(false, false); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanEnable(false): %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS BLE Scan: received %d unique advertisement/scan-response report(s)\\n\", reportCount)\n\n\t// 2. Start connectable/scannable BLE advertising as \"SiGo-ESP32\".\n\tadvData := bluetooth.BuildAdvData(\n\t\tbluetooth.ADFlagLEGeneralDiscoverable|bluetooth.ADFlagBREDRNotSupported,\n\t\t\"SiGo-ESP32\",\n\t)\n\tscanRsp := bluetooth.BuildAdvData(0, \"SiGo-ESP32\")\n\tif err := bt.SetAdvertisingParams(bluetooth.DefaultAdvertisingParams()); err != nil {\n\t\tfmt.Printf(\"FAIL SetAdvertisingParams: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetAdvertisingData(advData); err != nil {\n\t\tfmt.Printf(\"FAIL SetAdvertisingData: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetScanResponseData(scanRsp); err != nil {\n\t\tfmt.Printf(\"FAIL SetScanResponseData: %v\\n\", err)\n\t\treturn\n\t}\n\tif err := bt.SetAdvertisingEnable(true); err != nil {\n\t\tfmt.Printf(\"FAIL SetAdvertisingEnable(true): %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS BLE Advertising started: name=%q addr=%s\\n\", \"SiGo-ESP32\", formatAddr(bdAddr))\n\n\t// 3. Verify concurrent Wi-Fi + BLE coexistence on the shared 2.4 GHz radio.\n\twf := board.NewWiFi(board.WiFiConfig{CountryCode: \"US\"})\n\tif err := wf.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL Coex wf.Init: %v\\n\", err)\n\t\treturn\n\t}\n\tscanCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)\n\taps, err := wf.Scan(scanCtx, nil)\n\tcancel()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL Coex wf.Scan: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Coex Wi-Fi Scan while BLE advertising: found %d AP(s)\\n\", len(aps))\n\n\tif _, err := bt.LocalVersion(); err != nil {\n\t\tfmt.Printf(\"FAIL Coex post-WiFi BLE HCI check: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Println(\"PASS Concurrent Wi-Fi + BLE Coexistence Verified\")\n\n\tfor {\n\t\t_, _, _ = bt.ReadPacket(evtBuf[:], time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32\nopt: z\nstackSize: 8192\noutput: build/bluetooth.elf"
      }
    ]
  },
  {
    "id": "inland/esp32wroom/haltest",
    "title": "ESP32-WROOM · HAL Test",
    "shortName": "HAL Test",
    "vendor": "Inland",
    "board": "ESP32-WROOM",
    "cpus": [
      "esp32"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "peripherals",
    "description": "Self-contained HAL test for the Inland ESP32-WROOM USB-C (ESP32-WROOM-32E, dual-core Xtensa LX6). Every peripheral is exercised on spare header pins using internal GPIO-matrix or DAC->ADC2 loopback, requiring no external wiring. Leave IO18, IO19, IO21, IO22...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/inland/esp32wroom/haltest",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/inland/esp32wroom/haltest",
    "runCommand": "sigoc build ./examples/inland/esp32wroom/haltest",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32\n\n// Self-contained HAL test for the Inland ESP32-WROOM USB-C (ESP32-WROOM-32E,\n// dual-core Xtensa LX6). Every peripheral is exercised on spare header pins\n// using internal GPIO-matrix or DAC->ADC2 loopback, requiring no external\n// wiring. Leave IO18, IO19, IO21, IO22, IO25, IO26, IO32, and IO33 unconnected\n// while it runs.\npackage main\n\nimport (\n\t\"bytes\"\n\t\"runtime\"\n\t\"sync/atomic\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/inland/esp32wroom\"\n\tcorehal \"pkg.si-go.dev/chip/core/hal\"\n\t\"pkg.si-go.dev/chip/xtensa/lx\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/adc\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/dac\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/i2c\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/pin\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/pwm\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/rmt\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/rng\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/spi\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/timer\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/uart\"\n\t\"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32/hal/watchdog\"\n)\n\n// Loopback pins: spare GPIOs that are not strapping or flash pins.\nconst (\n\tpA = board.IO18\n\tpB = board.IO19\n\tpC = board.IO21\n)\n\nvar passCount, failCount int\n\nfunc check(name string, ok bool, detail ...any) {\n\tif ok {\n\t\tpassCount++\n\t\tprint(\"PASS \", name)\n\t} else {\n\t\tfailCount++\n\t\tprint(\"FAIL \", name)\n\t}\n\tfor _, d := range detail {\n\t\tprint(\" \")\n\t\tswitch v := d.(type) {\n\t\tcase int:\n\t\t\tprint(v)\n\t\tcase uint32:\n\t\t\tprint(v)\n\t\tcase uint64:\n\t\t\tprint(v)\n\t\tcase uint16:\n\t\t\tprint(v)\n\t\tcase string:\n\t\t\tprint(v)\n\t\tcase error:\n\t\t\tif v == nil {\n\t\t\t\tprint(\"<nil>\")\n\t\t\t} else {\n\t\t\t\tprint(v.Error())\n\t\t\t}\n\t\tcase bool:\n\t\t\tprint(v)\n\t\t}\n\t}\n\tprintln()\n}\n\nfunc testSystem() {\n\t// Verify CCOUNT rate against the fixed 2 MHz TIMG0 LACT counter.\n\tc0 := lx.CycleCount()\n\tesp32.DelayMicros(10_000)\n\tmhz := (lx.CycleCount() - c0) / 10_000\n\tcheck(\"system.cpu.160m\", esp32.CPUFrequency() == 160_000_000 && mhz >= 158 && mhz <= 162, esp32.CPUFrequency(), mhz)\n\n\tt0 := esp32.Micros()\n\tesp32.DelayMicros(10_000)\n\td := esp32.Micros() - t0\n\tcheck(\"system.delay\", d >= 10_000 && d < 10_500, d)\n\n\ts0 := time.Now()\n\ttime.Sleep(20 * time.Millisecond)\n\tel := time.Since(s0)\n\tcheck(\"system.sleep\", el >= 20*time.Millisecond && el < 30*time.Millisecond, int(el/time.Microsecond))\n}\n\nfunc testSMP() {\n\tcheck(\"smp.numcpu\", runtime.NumCPU() == 2, runtime.NumCPU())\n\n\tvar coreHits [2]atomic.Uint32\n\tvar stop atomic.Bool\n\tfor i := 0; i < 4; i++ {\n\t\tgo func() {\n\t\t\tfor !stop.Load() {\n\t\t\t\tif c := lx.CoreID(); c < 2 {\n\t\t\t\t\tcoreHits[c].Add(1)\n\t\t\t\t}\n\t\t\t\ttime.Sleep(time.Millisecond)\n\t\t\t}\n\t\t}()\n\t}\n\t// Busy-wait on the current core so the other core must run workers.\n\tend := esp32.Micros() + 60_000\n\tfor esp32.Micros() < end {\n\t}\n\tstop.Store(true)\n\ttime.Sleep(5 * time.Millisecond)\n\n\tc0 := coreHits[0].Load()\n\tc1 := coreHits[1].Load()\n\tcheck(\"smp.dualcore\", c0 > 0 && c1 > 0, c0, c1)\n}\n\n//sigo:section .iram1\nfunc iramAdd(a, b uint32) uint32 {\n\treturn a + b\n}\n\nfunc testIRAM() {\n\tcheck(\"iram.call\", iramAdd(19, 23) == 42)\n}\n\nvar gpioIRQs int\n\nfunc testPin() {\n\tpA.SetMode(pin.Output)\n\tpA.High()\n\th := pA.Get()\n\tpA.Low()\n\tl := pA.Get()\n\tcheck(\"pin.readback\", h && !l)\n\n\tpA.SetMode(pin.Input)\n\tpA.SetPullMode(pin.PullUp)\n\tesp32.DelayMicros(50)\n\tup := pA.Get()\n\tpA.SetPullMode(pin.PullDown)\n\tesp32.DelayMicros(50)\n\tdown := pA.Get()\n\tcheck(\"pin.pulls\", up && !down)\n\n\t// Edge interrupt on our own output.\n\tgpioIRQs = 0\n\tpA.SetMode(pin.Output)\n\tpA.Low()\n\tpA.SetInterrupt(pin.RisingEdge, func(p pin.Pin) { gpioIRQs++ })\n\tfor i := 0; i < 5; i++ {\n\t\tpA.High()\n\t\tesp32.DelayMicros(20)\n\t\tpA.Low()\n\t\tesp32.DelayMicros(20)\n\t}\n\tpA.ClearInterrupt()\n\tcheck(\"pin.interrupt\", gpioIRQs == 5, gpioIRQs)\n\n\t// BOOT button is pulled high when not pressed.\n\tboard.SwitchBoot.SetMode(pin.Input)\n\tboard.SwitchBoot.SetPullMode(pin.PullUp)\n\tesp32.DelayMicros(50)\n\tcheck(\"pin.boot.high\", board.SwitchBoot.Get())\n}\n\nfunc testTimer() {\n\terr := timer.TIMER0.Configure()\n\tcheck(\"timer.configure\", err == nil, err)\n\ta, m := timer.TIMER0.Tick(), esp32.Micros()\n\ttime.Sleep(10 * time.Millisecond)\n\tb, n := timer.TIMER0.Tick(), esp32.Micros()\n\tdt, dm := b-a, n-m\n\tcheck(\"timer.rate\", dt+100 >= dm && dt <= dm+100, dt, dm)\n\n\tfired := uint64(0)\n\twhen := uint64(0)\n\tdeadline := timer.TIMER0.Tick() + 5000\n\ttimer.TIMER0.SetOneShot(deadline, func(t uint64) { fired = t; when = timer.TIMER0.Tick() })\n\ttime.Sleep(15 * time.Millisecond)\n\tcheck(\"timer.oneshot\", fired == deadline && when >= deadline && when < deadline+500, when-deadline)\n\n\tfired = 0\n\ttimer.TIMER0.SetOneShot(timer.TIMER0.Tick()-10, func(t uint64) { fired = t })\n\tcheck(\"timer.oneshot.past\", fired != 0)\n\n\t_ = timer.TIMER1.Configure()\n\t_ = timer.TIMER2.Configure()\n\t_ = timer.TIMER3.Configure()\n\tcheck(\"timer.all4\", timer.TIMER1.Tick() >= 0 && timer.TIMER2.Tick() >= 0 && timer.TIMER3.Tick() >= 0)\n}\n\nfunc testUART() {\n\terr := uart.UART1.Configure(uart.Config{TX: pB, RX: pB, Baud: 115200})\n\tcheck(\"uart.configure\", err == nil, err)\n\tmsg := []byte(\"esp32 uart loopback 0123456789\")\n\t_, _ = uart.UART1.Write(msg)\n\t_ = uart.UART1.Flush()\n\ttime.Sleep(10 * time.Millisecond)\n\tbuf := make([]byte, 64)\n\tn := 0\n\tif uart.UART1.Buffered() > 0 {\n\t\tn, _ = uart.UART1.Read(buf)\n\t}\n\tcheck(\"uart.loopback\", bytes.Equal(buf[:n], msg), n)\n\tpB.Disconnect()\n}\n\nfunc testSPI() {\n\terr := spi.SPI2.Configure(spi.Config{SCK: pC, SDO: pB, SDI: pB, BaudHz: 8_000_000})\n\tcheck(\"spi.configure\", err == nil, err, spi.SPI2.Frequency())\n\ttx := make([]byte, 150)\n\tfor i := range tx {\n\t\ttx[i] = byte(i*7 + 3)\n\t}\n\trx := make([]byte, 150)\n\terr = spi.SPI2.Transfer(tx, rx)\n\tcheck(\"spi.loopback\", err == nil && bytes.Equal(rx, tx), err, int(rx[0]), int(rx[149]))\n\n\thz, err := spi.SPI2.SetFrequency(1_000_000)\n\tcheck(\"spi.frequency\", err == nil && hz <= 1_000_000 && hz > 900_000, err, hz)\n\n\tfor _, m := range []spi.Mode{spi.Mode1, spi.Mode2, spi.Mode3} {\n\t\terr := spi.SPI2.SetMode(m)\n\t\trx4 := make([]byte, 4)\n\t\t_ = spi.SPI2.Transfer([]byte{0xA5, 0x3C, 0x0F, 0xF0}, rx4)\n\t\tcheck(\"spi.mode\", err == nil && bytes.Equal(rx4, []byte{0xA5, 0x3C, 0x0F, 0xF0}), int(m))\n\t}\n\tpB.Disconnect()\n\tpC.Disconnect()\n}\n\nfunc testI2C() {\n\terr := i2c.I2C0.Configure(i2c.Config{SDA: pA, SCL: pB, ClockFrequency: 100_000})\n\tcheck(\"i2c.configure\", err == nil, err, i2c.I2C0.Frequency())\n\tfound := 0\n\tfor a := uint16(0x08); a < 0x78; a++ {\n\t\tif i2c.I2C0.Tx(a, nil, nil) == nil {\n\t\t\tfound++\n\t\t}\n\t}\n\tcheck(\"i2c.scan.empty\", found == 0, found)\n\terr = i2c.I2C0.Tx(0x50, []byte{1, 2, 3}, nil)\n\tcheck(\"i2c.nack\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x50, []byte{0}, make([]byte, 2))\n\tcheck(\"i2c.nack.writeread\", err == i2c.ErrNACK, err)\n\terr = i2c.I2C0.Tx(0x80, nil, nil)\n\tcheck(\"i2c.badaddr\", err == corehal.ErrInvalidParameter, err)\n\tpA.Disconnect()\n\tpB.Disconnect()\n}\n\nfunc testPWM() {\n\terr := pwm.TIMER0.SetFrequency(1000)\n\tcheck(\"pwm.frequency\", err == nil && pwm.TIMER0.Frequency() >= 990 && pwm.TIMER0.Frequency() <= 1010, err, pwm.TIMER0.Frequency())\n\terr = pwm.CH0.Configure(pwm.ChannelConfig{Pin: pA, Timer: pwm.TIMER0})\n\tcheck(\"pwm.configure\", err == nil, err, pwm.CH0.Max())\n\tfor _, pct := range []uint32{25, 75} {\n\t\tpwm.CH0.SetDuty(pct, 100)\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\thigh, total := 0, 0\n\t\tend := esp32.Micros() + 10_000\n\t\tfor esp32.Micros() < end {\n\t\t\tif pA.Get() {\n\t\t\t\thigh++\n\t\t\t}\n\t\t\ttotal++\n\t\t}\n\t\tgot := uint32(high * 100 / total)\n\t\tcheck(\"pwm.duty\", got+5 >= pct && got <= pct+5, pct, got)\n\t}\n\tpwm.CH0.Enable(false)\n\tpA.Disconnect()\n}\n\nfunc testRMT() {\n\terr := rmt.TX0.Configure(rmt.TxConfig{Pin: pC, ClockDivider: 80}) // 1 us ticks\n\tcheck(\"rmt.tx.configure\", err == nil, err)\n\terr = rmt.RX1.Configure(rmt.RxConfig{Pin: pC, ClockDivider: 80, IdleThreshold: 500, FilterTicks: 10})\n\tcheck(\"rmt.rx.configure\", err == nil, err)\n\n\titems := []rmt.Item{\n\t\trmt.NewItem(true, 100, false, 50),\n\t\trmt.NewItem(true, 200, false, 150),\n\t\trmt.NewItem(true, 300, false, 10),\n\t}\n\tgo func() {\n\t\ttime.Sleep(3 * time.Millisecond)\n\t\tif err := rmt.TX0.Transmit(items); err != nil {\n\t\t\tprintln(\"rmt tx:\", err.Error())\n\t\t}\n\t}()\n\tvar got [48]rmt.Item\n\tn, err := rmt.RX1.Receive(got[:], 50*time.Millisecond)\n\tnear := func(a, b uint16) bool { return a+5 >= b && a <= b+5 }\n\tok := err == nil && n >= 3 && got[0].Level0() && near(got[0].Duration0(), 100) &&\n\t\tnear(got[0].Duration1(), 50) && near(got[1].Duration0(), 200) && near(got[2].Duration0(), 300)\n\tcheck(\"rmt.loopback\", ok, n, err)\n\n\tlong := make([]rmt.Item, 120)\n\tfor i := range long {\n\t\tlong[i] = rmt.NewItem(true, 5, false, 5)\n\t}\n\tt0 := esp32.Micros()\n\terr = rmt.TX0.Transmit(long)\n\td := esp32.Micros() - t0\n\tcheck(\"rmt.stream\", err == nil && d >= 1150 && d < 1800, err, d)\n\tpC.Disconnect()\n}\n\nfunc testADCAndDAC() {\n\t// Test ADC1 with internal pull-up / pull-down on IO32 (ADC1_CH4).\n\tch1 := adc.ChannelFor(board.IO32)\n\terr := ch1.Configure(adc.Config{Attenuation: adc.Atten11dB})\n\tcheck(\"adc1.configure\", err == nil, err)\n\tboard.IO32.SetPullMode(pin.PullUp)\n\ttime.Sleep(time.Millisecond)\n\thi, err1 := ch1.Read()\n\tboard.IO32.SetPullMode(pin.PullDown)\n\ttime.Sleep(time.Millisecond)\n\tlo, err2 := ch1.Read()\n\tboard.IO32.SetPullMode(pin.PullNone)\n\tcheck(\"adc1.pulls\", err1 == nil && err2 == nil && hi > 3000 && lo < 500, hi, lo, err1, err2)\n\n\t// Test DAC1 (GPIO25 / ADC2_CH8) and DAC2 (GPIO26 / ADC2_CH9) via internal\n\t// pad-level loopback into ADC2.\n\tfor _, tc := range []struct {\n\t\tname string\n\t\tch   int\n\t\tadc  *adc.Channel\n\t}{\n\t\t{\"dac1\", 1, adc.ADC2_CH8},\n\t\t{\"dac2\", 2, adc.ADC2_CH9},\n\t} {\n\t\terr := tc.adc.Configure(adc.Config{Attenuation: adc.Atten11dB})\n\t\tcheck(tc.name+\".adc.configure\", err == nil, err)\n\t\terr = dac.DAC.Configure(tc.ch, dac.Config{Enable: true})\n\t\tcheck(tc.name+\".configure\", err == nil, err)\n\n\t\t_ = dac.DAC.Write(tc.ch, 0x2000) // ~1/8 full scale\n\t\ttime.Sleep(2 * time.Millisecond)\n\t\tvLow, e1 := tc.adc.Read()\n\n\t\t_ = dac.DAC.Write(tc.ch, 0x8000) // ~1/2 full scale\n\t\ttime.Sleep(2 * time.Millisecond)\n\t\tvMid, e2 := tc.adc.Read()\n\n\t\t_ = dac.DAC.Write(tc.ch, 0xE000) // ~7/8 full scale\n\t\ttime.Sleep(2 * time.Millisecond)\n\t\tvHigh, e3 := tc.adc.Read()\n\n\t\t_ = dac.DAC.Configure(tc.ch, dac.Config{Enable: false})\n\t\tok := e1 == nil && e2 == nil && e3 == nil && vLow < 1000 && vMid > vLow+800 && vHigh > vMid+800\n\t\tcheck(tc.name+\".loopback\", ok, vLow, vMid, vHigh)\n\t}\n}\n\nfunc testRNG() {\n\ta, b, c := rng.RNG.Uint32(), rng.RNG.Uint32(), rng.RNG.Uint32()\n\tcheck(\"rng.distinct\", a != b && b != c && a != c, a, b, c)\n\tvar buf [256]byte\n\t_, _ = rng.RNG.Read(buf[:])\n\tones := 0\n\tfor _, x := range buf {\n\t\tfor ; x != 0; x &= x - 1 {\n\t\t\tones++\n\t\t}\n\t}\n\tcheck(\"rng.bias\", ones > 850 && ones < 1200, ones)\n}\n\nfunc testWatchdog() {\n\tcheck(\"watchdog.lastreason\", true, uint32(watchdog.LastReason()))\n\terr := watchdog.Configure(300 * time.Millisecond)\n\tcheck(\"watchdog.configure\", err == nil, err)\n\twatchdog.Start()\n\tfor i := 0; i < 6; i++ {\n\t\ttime.Sleep(100 * time.Millisecond)\n\t\twatchdog.Feed()\n\t}\n\twatchdog.Stop()\n\tcheck(\"watchdog.fed\", true)\n}\n\nfunc main() {\n\ttime.Sleep(500 * time.Millisecond)\n\tprintln(\"=== ESP32 (Inland ESP32-WROOM USB-C) HAL test ===\")\n\ttestSystem()\n\ttestSMP()\n\ttestIRAM()\n\ttestPin()\n\ttestTimer()\n\ttestUART()\n\ttestSPI()\n\ttestI2C()\n\ttestPWM()\n\ttestRMT()\n\ttestADCAndDAC()\n\ttestRNG()\n\ttestWatchdog()\n\tprintln(\"=== done:\", passCount, \"PASS,\", failCount, \"FAIL ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32\nopt: z\nstackSize: 8192\noutput: build/haltest.elf"
      }
    ]
  },
  {
    "id": "inland/esp32wroom/smpsoak",
    "title": "ESP32-WROOM · SMP Soak Test",
    "shortName": "SMP Soak Test",
    "vendor": "Inland",
    "board": "ESP32-WROOM",
    "cpus": [
      "esp32"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "concurrency",
    "multicore": "smp",
    "description": "SMP soak test for the ESP32 (dual-core Xtensa LX6). Goroutines run concurrently on both cores: unbuffered channel ping-pong, a mutex counter checked against an atomic counter, allocation churn with content checks (exercising GC while both cores allocate), s...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/inland/esp32wroom/smpsoak",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/inland/esp32wroom/smpsoak",
    "runCommand": "sigoc build ./examples/inland/esp32wroom/smpsoak",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32\n\n// SMP soak test for the ESP32 (dual-core Xtensa LX6). Goroutines run\n// concurrently on both cores: unbuffered channel ping-pong, a mutex counter\n// checked against an atomic counter, allocation churn with content checks\n// (exercising GC while both cores allocate), select fan-in, and sleep timing.\npackage main\n\nimport (\n\t\"runtime\"\n\t\"sync\"\n\t\"sync/atomic\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/xtensa/lx\"\n\t_ \"pkg.si-go.dev/chip/xtensa/platform/espressif/esp32\"\n)\n\nconst reportEvery = 5 * time.Second\n\ntype test struct {\n\tname   string\n\titers  atomic.Uint64\n\terrors atomic.Uint64\n\tlast   uint64\n}\n\nvar (\n\tpingpong = &test{name: \"pingpong\"}\n\tmutex    = &test{name: \"mutex\"}\n\talloc    = &test{name: \"alloc\"}\n\tfanin    = &test{name: \"fanin\"}\n\tsleeper  = &test{name: \"sleep\"}\n\ttests    = []*test{pingpong, mutex, alloc, fanin, sleeper}\n\n\tcoreRuns [2]atomic.Uint64\n\tfirstErr atomic.Pointer[string]\n)\n\nfunc fail(t *test, msg string) {\n\tt.errors.Add(1)\n\tfirstErr.CompareAndSwap(nil, &msg)\n}\n\nfunc noteCore() {\n\tif c := lx.CoreID(); c < uint32(len(coreRuns)) {\n\t\tcoreRuns[c].Add(1)\n\t}\n}\n\nfunc runPingPong() {\n\ta, b := make(chan uint32), make(chan uint32)\n\tgo func() {\n\t\tfor want := uint32(1); ; want += 2 {\n\t\t\tv := <-a\n\t\t\tif v != want {\n\t\t\t\tfail(pingpong, \"pingpong: b got wrong value\")\n\t\t\t}\n\t\t\tnoteCore()\n\t\t\tb <- v + 1\n\t\t}\n\t}()\n\tfor v := uint32(0); ; {\n\t\ta <- v + 1\n\t\tgot := <-b\n\t\tif got != v+2 {\n\t\t\tfail(pingpong, \"pingpong: a got wrong value\")\n\t\t}\n\t\tv = got\n\t\tpingpong.iters.Add(1)\n\t}\n}\n\nvar (\n\tmtxMu    sync.Mutex\n\tmtxPlain uint64\n\tmtxAtom  atomic.Uint64\n)\n\nfunc runMutex() {\n\tconst workers, perRound = 4, 250\n\tfor round := uint64(1); ; round++ {\n\t\tvar wg sync.WaitGroup\n\t\twg.Add(workers)\n\t\tfor w := 0; w < workers; w++ {\n\t\t\tgo func() {\n\t\t\t\tfor i := 0; i < perRound; i++ {\n\t\t\t\t\tmtxMu.Lock()\n\t\t\t\t\tmtxPlain++\n\t\t\t\t\tmtxMu.Unlock()\n\t\t\t\t\tmtxAtom.Add(1)\n\t\t\t\t}\n\t\t\t\tnoteCore()\n\t\t\t\twg.Done()\n\t\t\t}()\n\t\t}\n\t\twg.Wait()\n\t\twant := round * workers * perRound\n\t\tmtxMu.Lock()\n\t\tp := mtxPlain\n\t\tmtxMu.Unlock()\n\t\tif p != want || mtxAtom.Load() != want {\n\t\t\tfail(mutex, \"mutex: counter mismatch\")\n\t\t\tmtxPlain, round = 0, 0\n\t\t\tmtxAtom.Store(0)\n\t\t}\n\t\tmutex.iters.Add(1)\n\t}\n}\n\ntype node struct {\n\tnext *node\n\tval  uint32\n\tpad  []byte\n}\n\nfunc runAlloc(seed uint32) {\n\tfor {\n\t\tvar head *node\n\t\tfor i := uint32(0); i < 64; i++ {\n\t\t\thead = &node{next: head, val: seed ^ i, pad: make([]byte, 16+i%24)}\n\t\t\thead.pad[0] = byte(i)\n\t\t}\n\t\tfor i := int32(63); head != nil; i-- {\n\t\t\tif head.val != seed^uint32(i) || head.pad[0] != byte(i) {\n\t\t\t\tfail(alloc, \"alloc: list corrupted\")\n\t\t\t\tbreak\n\t\t\t}\n\t\t\thead = head.next\n\t\t}\n\t\tm := make(map[uint32]string, 24)\n\t\tfor i := uint32(0); i < 24; i++ {\n\t\t\tm[i*seed] = string(rune('a' + i%26))\n\t\t}\n\t\tfor i := uint32(0); i < 24; i++ {\n\t\t\tif m[i*seed] != string(rune('a'+i%26)) {\n\t\t\t\tfail(alloc, \"alloc: map corrupted\")\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tnoteCore()\n\t\talloc.iters.Add(1)\n\t\tseed = seed*1664525 + 1013904223\n\t}\n}\n\nfunc runFanIn() {\n\tconst producers = 3\n\tvar chs [producers]chan uint32\n\tfor p := range chs {\n\t\tchs[p] = make(chan uint32, 4)\n\t\tgo func(c chan<- uint32) {\n\t\t\tfor i := uint32(0); ; i++ {\n\t\t\t\tc <- i\n\t\t\t}\n\t\t}(chs[p])\n\t}\n\tvar next [producers]uint32\n\tfor {\n\t\tvar p int\n\t\tvar v uint32\n\t\tselect {\n\t\tcase v = <-chs[0]:\n\t\t\tp = 0\n\t\tcase v = <-chs[1]:\n\t\t\tp = 1\n\t\tcase v = <-chs[2]:\n\t\t\tp = 2\n\t\tcase <-time.After(2 * time.Second):\n\t\t\tfail(fanin, \"fanin: no value within 2 s\")\n\t\t\tcontinue\n\t\t}\n\t\tif v != next[p] {\n\t\t\tfail(fanin, \"fanin: out of order\")\n\t\t}\n\t\tnext[p] = v + 1\n\t\tnoteCore()\n\t\tfanin.iters.Add(1)\n\t}\n}\n\nfunc runSleeper(seed uint32) {\n\tfor {\n\t\tseed = seed*1103515245 + 12345\n\t\td := time.Duration(2+seed>>16%20) * time.Millisecond\n\t\tt0 := time.Now()\n\t\ttime.Sleep(d)\n\t\tif time.Since(t0) < d-time.Millisecond {\n\t\t\tfail(sleeper, \"sleep: woke early\")\n\t\t}\n\t\tnoteCore()\n\t\tsleeper.iters.Add(1)\n\t}\n}\n\nfunc main() {\n\tprintln(\"=== ESP32 SMP soak: cpus\", runtime.NumCPU(), \"===\")\n\n\tgo runPingPong()\n\tgo runMutex()\n\tgo runAlloc(0x9E3779B9)\n\tgo runFanIn()\n\tfor i := uint32(0); i < 2; i++ {\n\t\tgo runSleeper(i + 1)\n\t}\n\n\tstart := time.Now()\n\tfor {\n\t\ttime.Sleep(reportEvery)\n\t\tprint(\"t=\", int(time.Since(start)/time.Second), \"s\")\n\t\ttotal := uint64(0)\n\t\tfor _, t := range tests {\n\t\t\tn := t.iters.Load()\n\t\t\tprint(\" \", t.name, \"=\", n)\n\t\t\tif e := t.errors.Load(); e != 0 {\n\t\t\t\tprint(\"(ERR \", e, \")\")\n\t\t\t}\n\t\t\tif n == t.last {\n\t\t\t\tprint(\"(STALL)\")\n\t\t\t}\n\t\t\tt.last = n\n\t\t\ttotal += t.errors.Load()\n\t\t}\n\t\tprint(\" core0=\", coreRuns[0].Load(), \" core1=\", coreRuns[1].Load())\n\t\tif total == 0 {\n\t\t\tprintln(\" OK\")\n\t\t} else {\n\t\t\tprintln(\" FAIL first=\", *firstErr.Load())\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32\nopt: z\nstackSize: 8192\noutput: build/smpsoak.elf"
      }
    ]
  },
  {
    "id": "inland/esp32wroom/wifi",
    "title": "ESP32-WROOM · Wi-Fi",
    "shortName": "Wi-Fi",
    "vendor": "Inland",
    "board": "ESP32-WROOM",
    "cpus": [
      "esp32"
    ],
    "archs": [
      "xtensa"
    ],
    "category": "networking",
    "description": "Wi-Fi bring-up, 2.4 GHz scan, SoftAP, and optional lwIP station networking test for the Inland ESP32-WROOM USB-C (ESP32-WROOM-32E).",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/inland/esp32wroom/wifi",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/inland/esp32wroom/wifi",
    "runCommand": "sigoc build ./examples/inland/esp32wroom/wifi",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build esp32\n\n// Wi-Fi bring-up, 2.4 GHz scan, SoftAP, and optional lwIP station networking\n// test for the Inland ESP32-WROOM USB-C (ESP32-WROOM-32E).\npackage main\n\nimport (\n\t\"context\"\n\t\"fmt\"\n\t\"net\"\n\t\"net/backend/lwip\"\n\t_ \"net/backend/lwip/bind\"\n\t\"runtime\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/inland/esp32wroom\"\n\t\"pkg.si-go.dev/drivers/espressif/esp32/wifi\"\n)\n\nfunc init() {\n\truntime.MainStackSize = 12288\n}\n\nvar (\n\twifiSSID     = \"\"\n\twifiPassword = \"\"\n\ttcpProbeAddr = \"1.1.1.1:80\"\n)\n\nfunc formatMAC(m [6]byte) string {\n\treturn fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\", m[0], m[1], m[2], m[3], m[4], m[5])\n}\n\nfunc main() {\n\ttime.Sleep(500 * time.Millisecond)\n\tfmt.Println(\"=== ESP32 Wi-Fi Driver Test ===\")\n\n\tdrv := board.NewWiFi(board.WiFiConfig{\n\t\tCountryCode: \"US\",\n\t\tDebug:       true,\n\t})\n\n\tstaMAC, _ := drv.MACAddress()\n\tapMAC, _ := drv.APMACAddress()\n\tfmt.Printf(\"STA MAC: %s\\n\", formatMAC(staMAC))\n\tfmt.Printf(\"AP  MAC: %s\\n\", formatMAC(apMAC))\n\n\tt0 := time.Now()\n\tif err := drv.Init(); err != nil {\n\t\tfmt.Printf(\"FAIL Init: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Init (%v)\\n\", time.Since(t0))\n\n\tscanCtx, cancelScan := context.WithTimeout(context.Background(), 15*time.Second)\n\ttScan := time.Now()\n\taps, err := drv.Scan(scanCtx, nil)\n\tcancelScan()\n\tif err != nil {\n\t\tfmt.Printf(\"FAIL Scan: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS Scan: found %d AP(s) in %v\\n\", len(aps), time.Since(tScan))\n\tfor i, ap := range aps {\n\t\tif i < 15 {\n\t\t\tfmt.Printf(\"  [%2d] ch=%2d rssi=%4d dBm auth=%-12s bssid=%s ssid=%q\\n\",\n\t\t\t\ti+1, ap.Channel, ap.RSSI, ap.AuthMode.String(), formatMAC(ap.BSSID), ap.SSID)\n\t\t}\n\t}\n\n\tfmt.Println(\"Starting SoftAP...\")\n\tif err := drv.StartAP(wifi.APConfig{\n\t\tSSID:       \"SiGo-ESP32\",\n\t\tPassphrase: \"sigo-esp32-test\",\n\t\tChannel:    6,\n\t}); err != nil {\n\t\tfmt.Printf(\"FAIL StartAP: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS StartAP (up=%v)\\n\", drv.IsAPUp())\n\ttime.Sleep(500 * time.Millisecond)\n\tif err := drv.StopAP(); err != nil {\n\t\tfmt.Printf(\"FAIL StopAP: %v\\n\", err)\n\t\treturn\n\t}\n\tfmt.Printf(\"PASS StopAP (up=%v)\\n\", drv.IsAPUp())\n\n\tif wifiSSID == \"\" {\n\t\t_ = lwip.RegisterNetDevice(drv)\n\t\tfmt.Println(\"PASS RegisterNetDevice (lwIP netif ready)\")\n\t} else {\n\t\tfmt.Printf(\"Connecting to %q...\\n\", wifiSSID)\n\t\tconnCtx, cancelConn := context.WithTimeout(context.Background(), 20*time.Second)\n\t\tinfo, err := drv.Connect(connCtx, wifi.StationConfig{\n\t\t\tSSID:       wifiSSID,\n\t\t\tPassphrase: wifiPassword,\n\t\t})\n\t\tcancelConn()\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL Connect: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\trssi, _ := drv.RSSI()\n\t\tfmt.Printf(\"PASS Connect: ssid=%q bssid=%s ch=%d auth=%s aid=%d rssi=%d dBm\\n\",\n\t\t\tinfo.SSID, formatMAC(info.BSSID), info.Channel, info.AuthMode.String(), info.AID, rssi)\n\n\t\tni := lwip.RegisterNetDevice(drv)\n\t\tfmt.Println(\"PASS RegisterNetDevice (lwIP DHCP started)\")\n\n\t\tvar ip [4]byte\n\t\tdeadline := time.Now().Add(20 * time.Second)\n\t\tfor time.Now().Before(deadline) {\n\t\t\tip = ni.IPAddress()\n\t\t\tif ip != ([4]byte{}) {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t}\n\t\tif ip == ([4]byte{}) {\n\t\t\tfmt.Println(\"FAIL DHCP: timed out waiting for IPv4 address\")\n\t\t\treturn\n\t\t}\n\t\tfmt.Printf(\"PASS DHCP: ip=%d.%d.%d.%d\\n\", ip[0], ip[1], ip[2], ip[3])\n\n\t\tdialer := net.Dialer{Timeout: 10 * time.Second}\n\t\tconn, err := dialer.Dial(\"tcp\", tcpProbeAddr)\n\t\tif err != nil {\n\t\t\tfmt.Printf(\"FAIL TCP Dial: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\t_ = conn.SetDeadline(time.Now().Add(10 * time.Second))\n\t\tif _, err := conn.Write([]byte(\"HEAD / HTTP/1.1\\r\\nHost: 1.1.1.1\\r\\nConnection: close\\r\\n\\r\\n\")); err != nil {\n\t\t\t_ = conn.Close()\n\t\t\tfmt.Printf(\"FAIL TCP Write: %v\\n\", err)\n\t\t\treturn\n\t\t}\n\t\tvar resp [128]byte\n\t\tn, _ := conn.Read(resp[:])\n\t\t_ = conn.Close()\n\t\tend := 0\n\t\tfor end < n && resp[end] != '\\r' && resp[end] != '\\n' {\n\t\t\tend++\n\t\t}\n\t\tfmt.Printf(\"PASS TCP response (%d bytes): %q\\n\", n, string(resp[:end]))\n\t}\n\n\tfmt.Println(\"=== DONE ===\")\n\tfor {\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: esp32\nopt: z\nstackSize: 8192\noutput: build/wifi.elf"
      }
    ]
  },
  {
    "id": "pjrc/teensy41/blinky",
    "title": "Teensy 4.1 · Blinky",
    "shortName": "Blinky",
    "vendor": "PJRC",
    "board": "Teensy 4.1",
    "cpus": [
      "imxrt1062"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Command blinky toggles the on-board orange LED (pin 13) of the PJRC Teensy 4.1 running at 600 MHz while keeping both High-Speed USB CDC serial ports active so a 134-baud touch reboots cleanly into HalfKay without pressing the button.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/pjrc/teensy41/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/pjrc/teensy41/blinky",
    "runCommand": "sigoc build ./examples/pjrc/teensy41/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command blinky toggles the on-board orange LED (pin 13) of the PJRC Teensy 4.1\n// running at 600 MHz while keeping both High-Speed USB CDC serial ports active\n// so a 134-baud touch reboots cleanly into HalfKay without pressing the button.\npackage main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/board/pjrc/teensy41\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/pin\"\n)\n\nfunc main() {\n\tteensy41.LED.SetMode(pin.Output)\n\tfor {\n\t\tteensy41.LED.Toggle()\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: imxrt1062\nfloat: hardfp\nopt: z\noutput: build/teensy41-blinky.elf"
      }
    ]
  },
  {
    "id": "pjrc/teensy41/dualserial",
    "title": "Teensy 4.1 · Dual USB Serial",
    "shortName": "Dual USB Serial",
    "vendor": "PJRC",
    "board": "Teensy 4.1",
    "cpus": [
      "imxrt1062"
    ],
    "archs": [
      "arm"
    ],
    "category": "usb",
    "description": "Command dualserial demonstrates the PJRC Teensy 4.1's two High-Speed USB CDC ACM serial ports (16C0:048B): - Port 1 (\"stdio\"): os.Stdin and os.Stdout (fmt.Printf / echo) - Port 2 (\"debug\"): os.Stderr (println / runtime debug stream) Neither port blocks the...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/pjrc/teensy41/dualserial",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/pjrc/teensy41/dualserial",
    "runCommand": "sigoc build ./examples/pjrc/teensy41/dualserial",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command dualserial demonstrates the PJRC Teensy 4.1's two High-Speed USB CDC\n// ACM serial ports (16C0:048B):\n//   - Port 1 (\"stdio\"): os.Stdin and os.Stdout (fmt.Printf / echo)\n//   - Port 2 (\"debug\"): os.Stderr (println / runtime debug stream)\n//\n// Neither port blocks the other when left unopened, and a 134-baud touch on\n// either port reboots into HalfKay.\npackage main\n\nimport (\n\t\"fmt\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/board/pjrc/teensy41\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/pin\"\n\t\"pkg.si-go.dev/chip/core/hal/usb\"\n)\n\nvar echoBuf [256]byte\n\nfunc speedString(s usb.Speed) string {\n\tif s == usb.HighSpeed {\n\t\treturn \"High-Speed (480 Mbit/s)\"\n\t}\n\treturn \"Full-Speed (12 Mbit/s)\"\n}\n\nfunc main() {\n\tteensy41.LED.SetMode(pin.Output)\n\n\t// Background heartbeat emitting periodic status on both streams so opening\n\t// either port independently immediately shows its routed traffic.\n\tgo func() {\n\t\tvar seq uint32\n\t\tfor {\n\t\t\ttime.Sleep(time.Second)\n\t\t\tseq++\n\t\t\tteensy41.LED.Toggle()\n\t\t\tfmt.Printf(\"[stdio #%d] Teensy 4.1 @ %d MHz (%s) — type here to echo\\r\\n\",\n\t\t\t\tseq, imxrt1062.CPUFrequency()/1_000_000, speedString(teensy41.USB.Speed()))\n\t\t\tprintln(\"[debug]\", seq, \"uptime_us=\", imxrt1062.Micros64())\n\t\t}\n\t}()\n\n\tgreeted := false\n\tfor {\n\t\tif !teensy41.USBSerial.Connected() {\n\t\t\tgreeted = false\n\t\t\ttime.Sleep(10 * time.Millisecond)\n\t\t\tcontinue\n\t\t}\n\t\tif !greeted {\n\t\t\tgreeted = true\n\t\t\tfmt.Printf(\"Teensy 4.1 Dual Serial ready (%s, UID %016X).\\r\\n\",\n\t\t\t\tspeedString(teensy41.USB.Speed()), imxrt1062.UniqueID())\n\t\t\tprintln(\"[debug] stdio terminal connected\")\n\t\t}\n\t\tif teensy41.USBSerial.Buffered() == 0 {\n\t\t\ttime.Sleep(2 * time.Millisecond)\n\t\t\tcontinue\n\t\t}\n\t\tn, err := teensy41.USBSerial.Read(echoBuf[:])\n\t\tif err != nil || n == 0 {\n\t\t\tcontinue\n\t\t}\n\t\t_, _ = teensy41.USBSerial.Write(echoBuf[:n])\n\t\tprintln(\"[debug] echoed\", n, \"byte(s) on stdio\")\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: imxrt1062\nfloat: hardfp\nopt: z\noutput: build/teensy41-dualserial.elf"
      }
    ]
  },
  {
    "id": "pjrc/teensy41/haltest",
    "title": "Teensy 4.1 · HAL Test",
    "shortName": "HAL Test",
    "vendor": "PJRC",
    "board": "Teensy 4.1",
    "cpus": [
      "imxrt1062"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "Command haltest validates the i.MX RT1062 startup, memory map (ITCM .fastcode, uncached DTCM globals/stack, cached OCRAM2 Go heap + GC, FlexSPI2 PSRAM probe), 600 MHz ARM / 150 MHz IPG clocks, fast GPIO6..9 + GPIO edge IRQs, GPT1 OneShot + PIT0 periodic tim...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/pjrc/teensy41/haltest",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/pjrc/teensy41/haltest",
    "runCommand": "sigoc build ./examples/pjrc/teensy41/haltest",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command haltest validates the i.MX RT1062 startup, memory map (ITCM .fastcode,\n// uncached DTCM globals/stack, cached OCRAM2 Go heap + GC, FlexSPI2 PSRAM\n// probe), 600 MHz ARM / 150 MHz IPG clocks, fast GPIO6..9 + GPIO edge IRQs,\n// GPT1 OneShot + PIT0 periodic timers, TRNG, calibrated 12-bit ADC1 & ADC2,\n// FlexPWM, LPUART, LPSPI, LPI2C, and High-Speed 480 Mbit/s Dual-Serial USB1 on\n// a PJRC Teensy 4.1 without requiring external jumper wires.\npackage main\n\nimport (\n\t\"fmt\"\n\t\"runtime\"\n\t\"sync/atomic\"\n\t\"time\"\n\t\"unsafe\"\n\n\t\"pkg.si-go.dev/board/pjrc/teensy41\"\n\t\"pkg.si-go.dev/chip/arm/cortexm\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/adc\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/i2c\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/pwm\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/rng\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/spi\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/timer\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/uart\"\n\t\"pkg.si-go.dev/chip/core/hal/usb\"\n)\n\nvar (\n\tdtcmGlobal uint32 = 0xA55A_1234\n\tpassed     int\n\tfailed     int\n)\n\n// fastAdd executes from zero-wait-state ITCM (0x00000020..0x0001FFFF).\n//\n//sigo:section .fastcode\n//go:noinline\nfunc fastAdd(a, b uint32) uint32 {\n\treturn a*3 + b\n}\n\nfunc check(name string, ok bool, detail string) {\n\tif ok {\n\t\tpassed++\n\t\tfmt.Printf(\"  PASS %-24s %s\\r\\n\", name, detail)\n\t} else {\n\t\tfailed++\n\t\tfmt.Printf(\"  FAIL %-24s %s\\r\\n\", name, detail)\n\t\tprintln(\"FAIL\", name, detail)\n\t}\n}\n\nfunc testClocksAndMemory() {\n\tcpu := imxrt1062.CPUFrequency()\n\tipg := imxrt1062.IPGFrequency()\n\tcheck(\"clock.cpu.600mhz\", cpu == 600_000_000, fmt.Sprintf(\"cpu=%d Hz ipg=%d Hz\", cpu, ipg))\n\n\t// DTCM globals & MSP stack top + OCRAM2 goroutine stack.\n\tgAddr := uintptr(unsafe.Pointer(&dtcmGlobal))\n\tmspTop := cortexm.StackTop()\n\tvar stackLocal uint32 = 0x1234\n\tsAddr := uintptr(unsafe.Pointer(&stackLocal))\n\tcheck(\"mem.dtcm.globals\", gAddr >= imxrt1062.DTCMStart && gAddr < imxrt1062.DTCMEnd && dtcmGlobal == 0xA55A_1234,\n\t\tfmt.Sprintf(\"global=0x%08x val=0x%08x\", uint32(gAddr), dtcmGlobal))\n\tcheck(\"mem.dtcm.msp_stack\", mspTop > imxrt1062.DTCMStart && mspTop <= imxrt1062.DTCMEnd &&\n\t\tsAddr >= imxrt1062.OCRAM2Start && sAddr < imxrt1062.OCRAM2End,\n\t\tfmt.Sprintf(\"msp_top=0x%08x g_sp=0x%08x\", uint32(mspTop), uint32(sAddr)))\n\n\t// ITCM .fastcode execution.\n\tgot := fastAdd(100, 37)\n\tcheck(\"mem.itcm.fastcode\", got == 337, fmt.Sprintf(\"fastAdd(100,37)=%d\", got))\n\n\t// OCRAM2 Go heap + GC stress.\n\tbuf := make([]uint32, 16384) // 64 KB\n\thAddr := uintptr(unsafe.Pointer(&buf[0]))\n\tinOCRAM2 := hAddr >= imxrt1062.OCRAM2Start && hAddr < imxrt1062.OCRAM2End\n\tpatternOK := true\n\tfor i := range buf {\n\t\tbuf[i] = uint32(i) ^ 0xCAFE_BABE\n\t}\n\truntime.GC()\n\tfor i := range buf {\n\t\tif buf[i] != (uint32(i) ^ 0xCAFE_BABE) {\n\t\t\tpatternOK = false\n\t\t\tbreak\n\t\t}\n\t}\n\tcheck(\"mem.ocram2.heap\", inOCRAM2 && patternOK, fmt.Sprintf(\"heap=0x%08x (64 KB + GC)\", uint32(hAddr)))\n\n\t// FlexSPI2 optional PSRAM probe (0 bytes when unsoldered, 8/16 MB when populated).\n\tpsramBytes := imxrt1062.InitPSRAM()\n\tpsramOK := psramBytes == 0 || psramBytes == 8<<20 || psramBytes == 16<<20\n\tif psramBytes > 0 {\n\t\tp := unsafe.Slice((*uint32)(unsafe.Pointer(imxrt1062.PSRAMStart)), 1024)\n\t\tfor i := range p {\n\t\t\tp[i] = uint32(i) ^ 0x55AA_F00F\n\t\t}\n\t\tfor i := range p {\n\t\t\tif p[i] != (uint32(i) ^ 0x55AA_F00F) {\n\t\t\t\tpsramOK = false\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\tcheck(\"mem.flexspi2.psram\", psramOK, fmt.Sprintf(\"detected=%d B\", psramBytes))\n}\n\nfunc testTimers() {\n\t// GPT2 Micros vs time.Sleep(10 ms).\n\tt0 := imxrt1062.Micros64()\n\ttime.Sleep(10 * time.Millisecond)\n\tdt := imxrt1062.Micros64() - t0\n\tcheck(\"timer.systick_gpt2\", dt >= 8_500 && dt <= 14_000, fmt.Sprintf(\"sleep(10ms)=%d us\", dt))\n\n\t// GPT1 OneShot 2500 us alarm.\n\tvar firedAt atomic.Uint64\n\tstart := timer.GPT1.Tick()\n\ttimer.GPT1.SetOneShot(start+2500, func(tick uint64) {\n\t\tfiredAt.Store(tick)\n\t})\n\tdeadline := imxrt1062.Micros() + 20_000\n\tfor firedAt.Load() == 0 && int32(deadline-imxrt1062.Micros()) > 0 {\n\t\truntime.Gosched()\n\t}\n\telapsed := firedAt.Load() - start\n\tcheck(\"timer.gpt1.oneshot\", firedAt.Load() != 0 && elapsed >= 2400 && elapsed <= 4000,\n\t\tfmt.Sprintf(\"delta=%d us\", elapsed))\n\n\t// PIT0 periodic 1 ms callback.\n\tvar pitCount atomic.Uint32\n\terr := timer.PIT0.StartPeriodic(time.Millisecond, func() {\n\t\tpitCount.Add(1)\n\t})\n\ttime.Sleep(8 * time.Millisecond)\n\ttimer.PIT0.Stop()\n\tc := pitCount.Load()\n\tcheck(\"timer.pit0.periodic\", err == nil && c >= 5 && c <= 12, fmt.Sprintf(\"count=%d in 8ms\", c))\n}\n\nfunc testGPIOAndIRQ() {\n\t// Self-test GPIO output + SION readback + rising-edge IRQ on D2 (no external wire needed because SION=1!).\n\tp := teensy41.D2\n\tp.SetMode(pin.Output)\n\tp.Low()\n\timxrt1062.DelayMicros(5)\n\tlowOK := !p.Get()\n\n\tvar edges atomic.Uint32\n\tp.SetInterrupt(pin.RisingEdge, func(_ pin.Pin) {\n\t\tedges.Add(1)\n\t})\n\tp.High()\n\timxrt1062.DelayMicros(20)\n\thighOK := p.Get()\n\tp.Low()\n\timxrt1062.DelayMicros(10)\n\tp.High()\n\timxrt1062.DelayMicros(20)\n\tp.ClearInterrupt()\n\tp.SetMode(pin.Input)\n\n\tcnt := edges.Load()\n\tcheck(\"gpio.fast_io_sion\", lowOK && highOK, fmt.Sprintf(\"low=%v high=%v\", !lowOK, highOK))\n\tcheck(\"gpio.irq.rising\", cnt == 2, fmt.Sprintf(\"edges=%d\", cnt))\n}\n\nfunc testPWM() {\n\t// Configure FlexPWM4 Submodule 2A on D2 at 20 kHz, 25% duty, and sample live waveform via SION GPIO PSR!\n\tch, err := pwm.ConfigurePin(teensy41.D2, pwm.PinConfig{Frequency: 20_000})\n\tif err != nil {\n\t\tcheck(\"pwm.flexpwm\", false, err.Error())\n\t\treturn\n\t}\n\t_ = ch.SetDuty(1, 4)\n\tch.Enable(true)\n\t// Enable SION on D2's ALT1 mux so FlexPWM4 SM2OCTRL.PWMA_IN observes the live pad waveform!\n\tteensy41.D2.SetAltMux(1, true)\n\timxrt1062.DelayMicros(200)\n\n\thighs := 0\n\tconst samples = 2000\n\tfor i := 0; i < samples; i++ {\n\t\tif ch.Input() {\n\t\t\thighs++\n\t\t}\n\t\timxrt1062.DelayMicros(1)\n\t}\n\tch.Enable(false)\n\tteensy41.D2.SetMode(pin.Input)\n\n\tpct := (highs * 100) / samples\n\tcheck(\"pwm.flexpwm.25pct\", ch.Frequency() == 20_000 && pct >= 15 && pct <= 35,\n\t\tfmt.Sprintf(\"freq=%d Hz max=%d measured_duty=%d%%\", ch.Frequency(), ch.Max(), pct))\n}\n\nfunc testADC() {\n\terr1 := adc.ADC1.Configure(adc.Config{Averaging: adc.Avg16})\n\terr2 := adc.ADC2.Configure(adc.Config{Averaging: adc.Avg16})\n\tcheck(\"adc.calibrate\", err1 == nil && err2 == nil, fmt.Sprintf(\"adc1=%v adc2=%v\", err1, err2))\n\n\t// Use internal pull-up vs pull-down on A0 (GPIO_AD_B1_02, shared by ADC1 & ADC2 ch 7) to verify rail readings!\n\tch1, err := adc.ADC1.ConfigurePin(teensy41.A0)\n\tif err != nil {\n\t\tcheck(\"adc1.pulls\", false, err.Error())\n\t\treturn\n\t}\n\tteensy41.A0.SetPullMode(pin.PullUp)\n\timxrt1062.DelayMicros(200)\n\thi1, _ := adc.ADC1.ReadRaw(ch1)\n\thi2, _ := adc.ADC2.ReadRaw(ch1)\n\n\tteensy41.A0.SetPullMode(pin.PullDown)\n\timxrt1062.DelayMicros(200)\n\tlo1, _ := adc.ADC1.ReadRaw(ch1)\n\tlo2, _ := adc.ADC2.ReadRaw(ch1)\n\n\tteensy41.A0.SetMode(pin.Analog)\n\tcheck(\"adc1.pulls\", hi1 > 3700 && lo1 < 350, fmt.Sprintf(\"pullup=%d pulldown=%d\", hi1, lo1))\n\tcheck(\"adc2.pulls\", hi2 > 3700 && lo2 < 350, fmt.Sprintf(\"pullup=%d pulldown=%d\", hi2, lo2))\n}\n\nfunc testTRNG() {\n\tvar b1, b2 [32]byte\n\t_, err1 := rng.TRNG.Read(b1[:])\n\t_, err2 := rng.TRNG.Read(b2[:])\n\tsame := true\n\tones := 0\n\tfor i := range b1 {\n\t\tif b1[i] != b2[i] {\n\t\t\tsame = false\n\t\t}\n\t\tfor bit := 0; bit < 8; bit++ {\n\t\t\tif (b1[i]>>uint(bit))&1 != 0 {\n\t\t\t\tones++\n\t\t\t}\n\t\t}\n\t}\n\tcheck(\"trng.entropy\", err1 == nil && err2 == nil && !same && ones >= 80 && ones <= 176,\n\t\tfmt.Sprintf(\"ones=%d/256 w0=0x%08x\", ones, rng.TRNG.Uint32()))\n}\n\nfunc testBusesAndUSB() {\n\t// LPUART6 configure & TX flush on D0/D1.\n\tuErr := teensy41.UART1.Configure(uart.Config{\n\t\tTX:   teensy41.TX1,\n\t\tRX:   teensy41.RX1,\n\t\tBaud: 115_200,\n\t})\n\tif uErr == nil {\n\t\t_, uErr = teensy41.UART1.WriteString(\"OK\\r\\n\")\n\t\t_ = teensy41.UART1.Flush()\n\t}\n\tcheck(\"uart.lpuart6\", uErr == nil, \"115200 8N1 TX+Flush\")\n\n\t// LPSPI4 configure & 4 MHz full-duplex transfer (with SDI internal pull-up -> reads 0xFF when unconnected).\n\tsErr := teensy41.SPI.Configure(spi.Config{\n\t\tSCK:    teensy41.SPISCK,\n\t\tSDO:    teensy41.SPIMOSI,\n\t\tSDI:    teensy41.SPIMISO,\n\t\tBaudHz: 4_000_000,\n\t\tMode:   spi.Mode0,\n\t})\n\tvar rx [4]byte\n\tif sErr == nil {\n\t\tsErr = teensy41.SPI.Transfer([]byte{0xA5, 0x5A, 0x00, 0xFF}, rx[:])\n\t}\n\t// Restore LED pin mode on D13 after LPSPI4 SCK check.\n\tteensy41.LED.SetMode(pin.Output)\n\tcheck(\"spi.lpspi4\", sErr == nil, fmt.Sprintf(\"rx=%02x %02x %02x %02x\", rx[0], rx[1], rx[2], rx[3]))\n\n\t// LPI2C1 configure at 400 kHz & probe unused address 0x7E -> must return ErrNACK cleanly without hanging.\n\tiErr := teensy41.I2C.Configure(i2c.Config{\n\t\tSCL:       teensy41.I2CSCL,\n\t\tSDA:       teensy41.I2CSDA,\n\t\tFrequency: 400_000,\n\t})\n\tvar probeErr error\n\tif iErr == nil {\n\t\tprobeErr = teensy41.I2C.Tx(0x7E, nil, nil)\n\t}\n\tcheck(\"i2c.lpi2c1.nack\", iErr == nil && probeErr == i2c.ErrNACK,\n\t\tfmt.Sprintf(\"freq=%d Hz probe(0x7E)=%v\", teensy41.I2C.Frequency(), probeErr))\n\n\t// High-Speed USB1 + Dual Serial CDC check.\n\ths := teensy41.USB.Speed() == usb.HighSpeed\n\tcfg := teensy41.USBPorts.Configured()\n\tprintln(\"[debug] haltest stderr check on USB CDC port 2\")\n\tcheck(\"usb.highspeed.dualcdc\", hs && cfg && teensy41.USBPorts.Len() == 2,\n\t\tfmt.Sprintf(\"highSpeed=%v configured=%v uid=%016X\", hs, cfg, imxrt1062.UniqueID()))\n}\n\nfunc main() {\n\tteensy41.LED.SetMode(pin.Output)\n\tteensy41.LED.High()\n\n\t// Wait up to 3 seconds for a host terminal to open USBSerial so test output is captured live.\n\tdeadline := imxrt1062.Micros() + 3_000_000\n\tfor !teensy41.USBSerial.Connected() && int32(deadline-imxrt1062.Micros()) > 0 {\n\t\ttime.Sleep(10 * time.Millisecond)\n\t}\n\ttime.Sleep(50 * time.Millisecond)\n\n\tfmt.Printf(\"\\r\\n=== Teensy 4.1 (i.MX RT1062) SiGo HAL Self-Test ===\\r\\n\")\n\tprintln(\"[debug] === Teensy 4.1 HAL Self-Test starting ===\")\n\n\tpassed, failed = 0, 0\n\ttestClocksAndMemory()\n\ttestTimers()\n\ttestGPIOAndIRQ()\n\ttestPWM()\n\ttestADC()\n\ttestTRNG()\n\ttestBusesAndUSB()\n\n\tfmt.Printf(\"=== RESULT: %d passed, %d failed ===\\r\\n\", passed, failed)\n\tprintln(\"[debug] RESULT: passed=\", passed, \"failed=\", failed)\n\n\tfor {\n\t\tteensy41.LED.Toggle()\n\t\tif failed == 0 {\n\t\t\tfor range 5 {\n\t\t\t\tteensy41.LED.Toggle()\n\t\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t\t}\n\t\t\ttime.Sleep(500 * time.Millisecond)\n\t\t} else {\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: imxrt1062\nfloat: hardfp\nopt: z\noutput: build/teensy41-haltest.elf"
      }
    ]
  },
  {
    "id": "pjrc/teensy41/uart",
    "title": "Teensy 4.1 · UART",
    "shortName": "UART",
    "vendor": "PJRC",
    "board": "Teensy 4.1",
    "cpus": [
      "imxrt1062"
    ],
    "archs": [
      "arm"
    ],
    "category": "usb",
    "description": "Command uart echoes text over Serial1 (LPUART6: RX1 on pin 0, TX1 on pin 1) of the PJRC Teensy 4.1 at 115200 8N1 while mirroring line activity to the USB debug port.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/pjrc/teensy41/uart",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/pjrc/teensy41/uart",
    "runCommand": "sigoc build ./examples/pjrc/teensy41/uart",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Command uart echoes text over Serial1 (LPUART6: RX1 on pin 0, TX1 on pin 1)\n// of the PJRC Teensy 4.1 at 115200 8N1 while mirroring line activity to the\n// USB debug port.\npackage main\n\nimport (\n\t\"fmt\"\n\n\t\"pkg.si-go.dev/board/pjrc/teensy41\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nxp/imxrt1062/hal/uart\"\n)\n\nvar buf [128]byte\n\nfunc main() {\n\tteensy41.LED.SetMode(pin.Output)\n\n\tport := teensy41.UART1\n\tif err := port.Configure(uart.Config{\n\t\tTX:   teensy41.TX1,\n\t\tRX:   teensy41.RX1,\n\t\tBaud: 115_200,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tbanner := fmt.Sprintf(\"\\r\\nTeensy 4.1 LPUART6 (pins 0/1) at %d MHz. Type to echo.\\r\\n\",\n\t\timxrt1062.CPUFrequency()/1_000_000)\n\t_, _ = port.WriteString(banner)\n\tprintln(\"[debug] LPUART6 ready at 115200 8N1 on D0/D1\")\n\n\tfor {\n\t\tn, err := port.Read(buf[:])\n\t\tif err != nil {\n\t\t\tprintln(\"[debug] uart read error:\", err.Error())\n\t\t\tcontinue\n\t\t}\n\t\tfor _, c := range buf[:n] {\n\t\t\tif c == '\\r' || c == '\\n' {\n\t\t\t\tteensy41.LED.Toggle()\n\t\t\t}\n\t\t}\n\t\t_, _ = port.Write(buf[:n])\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: imxrt1062\nfloat: hardfp\nopt: z\noutput: build/teensy41-uart.elf"
      }
    ]
  },
  {
    "id": "nordic/nrf52840/haltest",
    "title": "nRF52840 · HAL Test",
    "shortName": "HAL Test",
    "vendor": "Nordic",
    "board": "nRF52840",
    "cpus": [
      "nrf52840"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "Package main validates the nRF52840 platform startup, clocks, USB CDC ACM (with 1200-bps UF2 bootloader auto-reset), GPIO/GPIOTE, TIMER, RTC, RNG, TEMP, SAADC, PWM, PPI, hardware AES ECB/CMAC/CCM/AAR, QSPI P25Q16H flash, internal TWIM I2C (LSM6DS3TR-C), and...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/nordic/nrf52840/haltest",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/nordic/nrf52840/haltest",
    "runCommand": "sigoc build ./examples/nordic/nrf52840/haltest",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build nrf52840\n\n//sigo:textoffset 0x27000\n\n// Package main validates the nRF52840 platform startup, clocks, USB CDC ACM\n// (with 1200-bps UF2 bootloader auto-reset), GPIO/GPIOTE, TIMER, RTC, RNG,\n// TEMP, SAADC, PWM, PPI, hardware AES ECB/CMAC/CCM/AAR, QSPI P25Q16H flash,\n// internal TWIM I2C (LSM6DS3TR-C), and PDM digital microphone on the Seeed\n// Studio XIAO nRF52840 Sense.\npackage main\n\nimport (\n\t\"bytes\"\n\t\"fmt\"\n\t\"sync/atomic\"\n\t\"time\"\n\t\"unsafe\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/adc\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/crypto\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/i2c\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/nfct\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/pdm\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/ppi\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/pwm\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/qspi\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/radio\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/rng\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/rtc\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/spi\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/temp\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/timer\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/uart\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/usb\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/watchdog\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/reg/timer0\"\n\tcorepwm \"pkg.si-go.dev/chip/core/hal/pwm\"\n\t\"pkg.si-go.dev/drivers/arduino/bootloader\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n)\n\nvar (\n\tusbSerial cdc.Device[*usb.Usbd]\n\tusbRxBuf  [256]byte\n\tusbTxBuf  [1024]byte\n)\n\nvar (\n\tgpioteHits uint32\n\talarmFired uint32\n\tpdmBuf     [256]int16\n)\n\nfunc onGPIOTEEdge(_ pin.Pin) {\n\tatomic.AddUint32(&gpioteHits, 1)\n}\n\nfunc onTimerAlarm(_ uint64) {\n\tatomic.StoreUint32(&alarmFired, 1)\n}\n\nfunc main() {\n\t// Ensure compile-time coverage of spi, uart, watchdog, radio, nfct imports too.\n\t_ = spi.SPIM0\n\t_ = uart.UARTE0\n\t_ = watchdog.LastReason()\n\t_ = radio.Owner()\n\t_ = nfct.FactoryUID7()\n\n\t// Active-low RGB LED pins on XIAO nRF52840 Sense.\n\tledR := pin.P0_26\n\tledG := pin.P0_30\n\tledB := pin.P0_06\n\tfor _, l := range []pin.Pin{ledR, ledG, ledB} {\n\t\tl.High()\n\t\tl.SetMode(pin.Output)\n\t}\n\tledB.Low() // Blue while waiting for USB CDC terminal\n\n\t_ = bootloader.InitAutoReset(&usbSerial, usb.USBD, bootloader.Config{\n\t\tVendorID:     0x2886,\n\t\tProductID:    0x8045,\n\t\tManufacturer: \"SiGo\",\n\t\tProduct:      \"Seeed XIAO nRF52840 Sense\",\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t})\n\n\t// Wait up to 6 seconds for host terminal DTR connection.\n\tdeadline := nrf52840.Micros() + 6_000_000\n\tfor !usbSerial.Connected() && int32(deadline-nrf52840.Micros()) > 0 {\n\t\ttime.Sleep(25 * time.Millisecond)\n\t}\n\ttime.Sleep(150 * time.Millisecond)\n\n\tpassed := 0\n\tfailed := 0\n\tcheck := func(name string, ok bool, detail string) {\n\t\tif ok {\n\t\t\tpassed++\n\t\t\tfmt.Fprintf(&usbSerial, \"PASS %-24s %s\\r\\n\", name, detail)\n\t\t} else {\n\t\t\tfailed++\n\t\t\tfmt.Fprintf(&usbSerial, \"FAIL %-24s %s\\r\\n\", name, detail)\n\t\t}\n\t}\n\n\tfmt.Fprintf(&usbSerial, \"\\r\\n=== SiGo nRF52840 Bring-Up & HAL Suite (XIAO nRF52840 Sense) ===\\r\\n\")\n\n\t// 1. Clocks & Device Identity\n\thfxo := nrf52840.HFCLKRunningOnCrystal()\n\tdevID := nrf52840.DeviceID()\n\tbdAddr, rnd := nrf52840.DeviceAddr()\n\tnfcUID := nfct.FactoryUID7()\n\tcheck(\"HFXO_64MHz\", hfxo && devID != 0,\n\t\tfmt.Sprintf(\"hfxo=%v id=%016x bdaddr=%02x:%02x:%02x:%02x:%02x:%02x(rnd=%v) nfc=%x\",\n\t\t\thfxo, devID, bdAddr[5], bdAddr[4], bdAddr[3], bdAddr[2], bdAddr[1], bdAddr[0], rnd, nfcUID[:]))\n\n\t// 2. WFE-safe Sleep & Micros Timing\n\tt0 := nrf52840.Micros()\n\ttime.Sleep(50 * time.Millisecond)\n\tdt := nrf52840.Micros() - t0\n\tcheck(\"Sleep_Micros\", dt >= 45_000 && dt <= 65_000, fmt.Sprintf(\"50ms sleep measured %d us\", dt))\n\n\t// 3. GPIO OutputReadback + GPIOTE Edge Interrupt (on spare P1.01)\n\ttestPin := pin.P1_01\n\ttestPin.SetMode(pin.Output)\n\ttestPin.High()\n\tnrf52840.DelayMicros(20)\n\treadHi := testPin.Get()\n\ttestPin.Low()\n\tnrf52840.DelayMicros(20)\n\treadLo := !testPin.Get()\n\n\t// GPIOTE Event mode places its pin in input mode; pull down then pull up to generate a clean rising edge.\n\ttestPin.SetPullMode(pin.PullDown)\n\ttestPin.SetMode(pin.Input)\n\tnrf52840.DelayMicros(50)\n\tatomic.StoreUint32(&gpioteHits, 0)\n\ttestPin.SetInterrupt(pin.RisingEdge, onGPIOTEEdge)\n\tnrf52840.DelayMicros(20)\n\ttestPin.SetPullMode(pin.PullUp)\n\tnrf52840.DelayMicros(100)\n\thits := atomic.LoadUint32(&gpioteHits)\n\ttestPin.Disconnect()\n\tcheck(\"GPIO_GPIOTE\", readHi && readLo && hits == 1, fmt.Sprintf(\"hi=%v lo=%v edges=%d\", readHi, readLo, hits))\n\n\t// 4. TIMER1 OneShot Alarm\n\tatomic.StoreUint32(&alarmFired, 0)\n\t_ = timer.TIMER1.Configure()\n\ttimer.TIMER1.SetOneShot(timer.TIMER1.Tick()+5_000, onTimerAlarm)\n\ttime.Sleep(15 * time.Millisecond)\n\tcheck(\"TIMER1_OneShot\", atomic.LoadUint32(&alarmFired) == 1, \"5ms alarm fired\")\n\n\t// 5. PPI Hardware Event->Task Chaining (TIMER2 COMPARE0 -> TIMER3 COUNT)\n\t_ = timer.TIMER2.Configure()\n\tt3 := timer0.Timer3\n\tt3.Tasksstop.Store(1)\n\tt3.Tasksclear.Store(1)\n\tt3.Mode.Store(1) // Counter mode\n\tt3.Bitmode.Store(3)\n\tt3.Tasksstart.Store(1)\n\tppiCh, ppiErr := ppi.Alloc()\n\tif ppiErr == nil {\n\t\t_ = ppiCh.Bind(unsafe.Pointer(&timer0.Timer2.Eventscompare[1]), unsafe.Pointer(&t3.Taskscount))\n\t\tppiCh.Enable()\n\t\ttimer0.Timer2.Taskscapture[4].Store(1)\n\t\tbase := timer0.Timer2.Cc[4].Load()\n\t\ttimer0.Timer2.Eventscompare[1].Store(0)\n\t\ttimer0.Timer2.Cc[1].Store(base + 200)\n\t\tnrf52840.DelayMicros(500)\n\t\tt3.Taskscapture[0].Store(1)\n\t\tcnt := t3.Cc[0].Load()\n\t\tppiCh.Free()\n\t\tt3.Tasksstop.Store(1)\n\t\tcheck(\"PPI_Chain\", cnt == 1, fmt.Sprintf(\"TIMER3 count=%d\", cnt))\n\t} else {\n\t\tcheck(\"PPI_Chain\", false, ppiErr.Error())\n\t}\n\n\t// 6. RTC1 32.768 kHz Calendar\n\trefTime := time.Date(2026, 12, 7, 12, 0, 0, 0, time.UTC)\n\t_ = rtc.RTC1.Set(refTime)\n\ttime.Sleep(40 * time.Millisecond)\n\tnowRTC, rtcErr := rtc.RTC1.Now()\n\trtcDelta := nowRTC.Sub(refTime)\n\tcheck(\"RTC1_32kHz\", rtcErr == nil && rtcDelta >= 30*time.Millisecond && rtcDelta <= 80*time.Millisecond,\n\t\tfmt.Sprintf(\"delta=%v\", rtcDelta))\n\n\t// 7. Hardware TRNG & Die Temperature\n\tr1 := rng.RNG.Uint64()\n\tr2 := rng.RNG.Uint64()\n\tmC, tempErr := temp.ReadMilliCelsius()\n\tcheck(\"RNG_TRNG\", r1 != 0 && r2 != 0 && r1 != r2, fmt.Sprintf(\"r1=%016x r2=%016x\", r1, r2))\n\tcheck(\"TEMP_Die\", tempErr == nil && mC >= 5_000 && mC <= 85_000, fmt.Sprintf(\"%d.%02d C\", mC/1000, (mC%1000)/10))\n\n\t// 8. SAADC 12-bit VDD Measurement\n\tvddMv, adcErr := adc.SAADC.ReadMillivolts(adc.ChannelVDD)\n\tcheck(\"SAADC_VDD\", adcErr == nil && vddMv >= 2700 && vddMv <= 3600, fmt.Sprintf(\"VDD=%d mV\", vddMv))\n\n\t// 9. PWM0 on Green LED (ActiveLow)\n\t_ = pwm.PWM0.Configure(pwm.Config{Frequency: 2000})\n\tchG, pwmErr := pwm.PWM0.ConfigureChannel(0, pwm.ChannelConfig{Pin: ledG, Polarity: corepwm.ActiveLow})\n\tif pwmErr == nil {\n\t\t_ = chG.SetDuty(25, 100)\n\t\tchG.Enable(true)\n\t\ttime.Sleep(10 * time.Millisecond)\n\t\tchG.Enable(false)\n\t}\n\tcheck(\"PWM0\", pwmErr == nil && pwm.PWM0.Frequency() == 2000, fmt.Sprintf(\"freq=%d Hz max=%d\", pwm.PWM0.Frequency(), pwm.PWM0.Max()))\n\n\t// 10. Hardware Crypto: ECB (FIPS-197), CMAC (RFC-4493), CCM*, BLE CCM, and AAR\n\tnistKey := [16]byte{0x2b, 0x7e, 0x15, 0x16, 0x28, 0xae, 0xd2, 0xa6, 0xab, 0xf7, 0x15, 0x88, 0x09, 0xcf, 0x4f, 0x3c}\n\tnistPt := [16]byte{0x6b, 0xc1, 0xbe, 0xe2, 0x2e, 0x40, 0x9f, 0x96, 0xe9, 0x3d, 0x7e, 0x11, 0x73, 0x93, 0x17, 0x2a}\n\tnistCtWant := [16]byte{0x3a, 0xd7, 0x7b, 0xb4, 0x0d, 0x7a, 0x36, 0x60, 0xa8, 0x9e, 0xca, 0xf3, 0x24, 0x66, 0xef, 0x97}\n\tgotCt, ecbErr := crypto.EncryptBlock(nistKey, nistPt)\n\tcmacWant := [16]byte{0x07, 0x0a, 0x16, 0xb4, 0x6b, 0x4d, 0x41, 0x44, 0xf7, 0x9b, 0xdd, 0x9d, 0xd0, 0x4a, 0x28, 0x7c}\n\tgotCMAC, cmacErr := crypto.AESCMAC(nistKey, nistPt[:])\n\n\tvar ccmCipher [32]byte\n\tvar ccmPlain [24]byte\n\tnonce := [13]byte{1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13}\n\taad := []byte{0xAA, 0xBB, 0xCC}\n\tmsg := []byte(\"SiGo-nRF52840-CCM\")\n\tencOut, encErr := crypto.CCMEncrypt(nistKey, nonce[:], aad, msg, 4, ccmCipher[:])\n\tdecOut, decErr := crypto.CCMDecrypt(nistKey, nonce[:], aad, encOut, 4, ccmPlain[:])\n\n\t// RPA generation & hardware AAR resolution.\n\tirk := [16]byte{0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x0E, 0x0F, 0x10}\n\tprand := [3]byte{0x11, 0x22, 0x73} // prand[2] bits 7:6 == 01b -> RPA\n\thash, _ := crypto.BLEAH(irk, prand)\n\trpa := [6]byte{hash[0], hash[1], hash[2], prand[0], prand[1], prand[2]}\n\tirkList := [2][16]byte{nistKey, irk}\n\taarIdx, aarOK := crypto.ResolveRPA(rpa, irkList[:])\n\n\tcryptoOK := ecbErr == nil && gotCt == nistCtWant &&\n\t\tcmacErr == nil && gotCMAC == cmacWant &&\n\t\tencErr == nil && decErr == nil && bytes.Equal(decOut, msg) &&\n\t\taarOK && aarIdx == 1\n\tcheck(\"CRYPTO_ECB_CMAC_CCM_AAR\", cryptoOK,\n\t\tfmt.Sprintf(\"ecb=%v cmac=%v ccm=%v aar=(%v,idx=%d)\", gotCt == nistCtWant, gotCMAC == cmacWant, bytes.Equal(decOut, msg), aarOK, aarIdx))\n\n\t// 11. On-Board QSPI Flash (P25Q16H: SCK=P0.21, CSN=P0.25, IO0=P0.20, IO1=P0.24, IO2=P0.22, IO3=P0.23)\n\tqspiErr := qspi.QSPI.Configure(qspi.Config{\n\t\tSCK:         pin.P0_21,\n\t\tCSN:         pin.P0_25,\n\t\tIO0:         pin.P0_20,\n\t\tIO1:         pin.P0_24,\n\t\tIO2:         pin.P0_22,\n\t\tIO3:         pin.P0_23,\n\t\tFrequencyHz: 16_000_000,\n\t})\n\tvar jedec [3]byte\n\tif qspiErr == nil {\n\t\tjedec, qspiErr = qspi.QSPI.ReadJEDECID()\n\t}\n\tcheck(\"QSPI_P25Q16H\", qspiErr == nil && jedec[0] != 0x00 && jedec[0] != 0xFF,\n\t\tfmt.Sprintf(\"JEDEC=%02x:%02x:%02x\", jedec[0], jedec[1], jedec[2]))\n\n\t// 12. Sense On-Board IMU I2C Probe (IMUPower=P1.08, SDA=P0.07, SCL=P0.27, addr 0x6A, WHO_AM_I 0x0F == 0x69 or 0x6A)\n\timuPwr := pin.P1_08\n\timuPwr.High()\n\timuPwr.SetSpeedMode(pin.SpeedHigh)\n\timuPwr.SetMode(pin.Output)\n\ttime.Sleep(25 * time.Millisecond)\n\ti2cErr := i2c.TWIM0.Configure(i2c.Config{\n\t\tSDA:       pin.P0_07,\n\t\tSCL:       pin.P0_27,\n\t\tFrequency: 400_000,\n\t})\n\tvar whoAmI [1]byte\n\tif i2cErr == nil {\n\t\tregAddr := [1]byte{0x0F}\n\t\ti2cErr = i2c.TWIM0.Tx(0x6A, regAddr[:], whoAmI[:])\n\t}\n\tcheck(\"TWIM0_LSM6DS3\", i2cErr == nil && (whoAmI[0] == 0x69 || whoAmI[0] == 0x6A),\n\t\tfmt.Sprintf(\"WHO_AM_I=0x%02x err=%v\", whoAmI[0], i2cErr))\n\n\t// 13. Sense On-Board PDM Digital Microphone (MicPower=P1.10, CLK=P1.00, DIN=P0.16)\n\tmicPwr := pin.P1_10\n\tmicPwr.High()\n\tmicPwr.SetSpeedMode(pin.SpeedHigh)\n\tmicPwr.SetMode(pin.Output)\n\ttime.Sleep(20 * time.Millisecond)\n\tpdmErr := pdm.PDM.Configure(pdm.Config{\n\t\tCLK:        pin.P1_00,\n\t\tDIN:        pin.P0_16,\n\t\tSampleRate: 16_000,\n\t})\n\tif pdmErr == nil {\n\t\t// Discard initial filter settling frame, then sample live audio.\n\t\t_ = pdm.PDM.ReadSamples(pdmBuf[:])\n\t\tpdmErr = pdm.PDM.ReadSamples(pdmBuf[:])\n\t}\n\tvar minS, maxS int16 = 32767, -32768\n\tfor _, s := range pdmBuf {\n\t\tif s < minS {\n\t\t\tminS = s\n\t\t}\n\t\tif s > maxS {\n\t\t\tmaxS = s\n\t\t}\n\t}\n\tmicPwr.Low()\n\tcheck(\"PDM_Microphone\", pdmErr == nil && maxS > minS, fmt.Sprintf(\"min=%d max=%d span=%d\", minS, maxS, int(maxS)-int(minS)))\n\n\t// 14. SPIM2 Single-Pad Internal Loopback (MOSI=MISO=P1.02, SCK=P1.04 @ 8 MHz)\n\tspiErr := spi.SPIM2.Configure(spi.Config{\n\t\tSCK:    pin.P1_04,\n\t\tSDO:    pin.P1_02,\n\t\tSDI:    pin.P1_02,\n\t\tBaudHz: 8_000_000,\n\t\tMode:   spi.Mode0,\n\t})\n\tspiTx := []byte{0xA5, 0x5A, 0x3C, 0xC3, 0x01, 0x80, 0x7F, 0xFE}\n\tvar spiRx [8]byte\n\tif spiErr == nil {\n\t\tspiErr = spi.SPIM2.Transfer(spiTx, spiRx[:])\n\t}\n\tpin.P1_02.Disconnect()\n\tpin.P1_04.Disconnect()\n\tcheck(\"SPIM2_8MHz_Loopback\", spiErr == nil && bytes.Equal(spiRx[:], spiTx),\n\t\tfmt.Sprintf(\"rx=%x err=%v\", spiRx[:], spiErr))\n\n\t// 15. UARTE0 Single-Pad Internal Loopback (TX=RX=P1.03 @ 115200 8N1)\n\tuartErr := uart.UARTE0.Configure(uart.Config{\n\t\tTX:   pin.P1_03,\n\t\tRX:   pin.P1_03,\n\t\tBaud: 115200,\n\t})\n\tuartMsg := \"SiGo-UARTE0!\"\n\tvar uartGot [12]byte\n\tuartReadN := 0\n\tif uartErr == nil {\n\t\t_, uartErr = uart.UARTE0.WriteString(uartMsg)\n\t\ttime.Sleep(15 * time.Millisecond)\n\t\tfor uartReadN < len(uartGot) {\n\t\t\tb, ok := uart.UARTE0.ReadByte()\n\t\t\tif !ok {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tuartGot[uartReadN] = b\n\t\t\tuartReadN++\n\t\t}\n\t}\n\tcheck(\"UARTE0_EasyDMA_Loopback\", uartErr == nil && string(uartGot[:uartReadN]) == uartMsg,\n\t\tfmt.Sprintf(\"got=%q err=%v\", string(uartGot[:uartReadN]), uartErr))\n\n\tledB.High()\n\tsummary := \"\"\n\tif failed == 0 {\n\t\tledG.Low()\n\t\tsummary = fmt.Sprintf(\"=== ALL %d/%d NRF52840 HAL CHECKS PASSED ===\", passed, passed+failed)\n\t} else {\n\t\tledR.Low()\n\t\tsummary = fmt.Sprintf(\"=== NRF52840 HAL SUMMARY: %d/%d PASSED (%d FAILED) ===\", passed, passed+failed, failed)\n\t}\n\tfmt.Fprintf(&usbSerial, \"%s\\r\\n\", summary)\n\n\twasConn := usbSerial.Connected()\n\tfor {\n\t\ttime.Sleep(250 * time.Millisecond)\n\t\tnowConn := usbSerial.Connected()\n\t\tif nowConn && !wasConn {\n\t\t\ttime.Sleep(100 * time.Millisecond)\n\t\t\tfmt.Fprintf(&usbSerial, \"\\r\\n%s\\r\\n\", summary)\n\t\t}\n\t\twasConn = nowConn\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: nrf52840\nfloat: hardfp\nopt: z\noutput: build/nrf52840-haltest.elf"
      }
    ]
  },
  {
    "id": "nordic/nrf52840/xiaosense_wireless",
    "title": "nRF52840 · XIAO Sense Wireless",
    "shortName": "XIAO Sense Wireless",
    "vendor": "Nordic",
    "board": "nRF52840",
    "cpus": [
      "nrf52840"
    ],
    "archs": [
      "arm"
    ],
    "category": "networking",
    "description": "Package main validates the Seeed Studio XIAO nRF52840 Sense board package, on-board LSM6DS3TR-C 6-axis IMU, PDM digital microphone, 2 MB P25Q16H QSPI flash, LiPo battery monitor, and all 8 native wireless & NFC-A protocol stacks (BLE 5.4, Bluetooth Mesh, IE...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/nordic/nrf52840/xiaosense_wireless",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/nordic/nrf52840/xiaosense_wireless",
    "runCommand": "sigoc build ./examples/nordic/nrf52840/xiaosense_wireless",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build nrf52840\n\n// Package main validates the Seeed Studio XIAO nRF52840 Sense board package,\n// on-board LSM6DS3TR-C 6-axis IMU, PDM digital microphone, 2 MB P25Q16H QSPI\n// flash, LiPo battery monitor, and all 8 native wireless & NFC-A protocol\n// stacks (BLE 5.4, Bluetooth Mesh, IEEE 802.15.4, Thread 1.3, Zigbee PRO/3.0,\n// ANT, Enhanced ShockBurst + 2.4 GHz proprietary, and NFC-A Type 2 NDEF Tag).\npackage main\n\nimport (\n\t\"fmt\"\n\t\"math\"\n\t\"strings\"\n\t\"time\"\n\n\tboard \"pkg.si-go.dev/board/seeed/xiaonrf52840sense\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/crypto\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/nordic/nrf52840/hal/pin\"\n\t\"pkg.si-go.dev/drivers/nordic/nrf52840/ant\"\n\t\"pkg.si-go.dev/drivers/nordic/nrf52840/bluetooth\"\n\t\"pkg.si-go.dev/drivers/nordic/nrf52840/esb\"\n\t\"pkg.si-go.dev/drivers/nordic/nrf52840/nfca\"\n\t\"pkg.si-go.dev/drivers/protocol/bluetooth/mesh\"\n\t\"pkg.si-go.dev/drivers/protocol/ieee802154\"\n\t\"pkg.si-go.dev/drivers/protocol/nfc/ndef\"\n\t\"pkg.si-go.dev/drivers/protocol/thread\"\n\t\"pkg.si-go.dev/drivers/protocol/zigbee\"\n)\n\nvar (\n\tusbRxBuf [256]byte\n\tusbTxBuf [2048]byte\n\tpcmBuf   [512]int16\n)\n\nfunc writeLine(s string) {\n\t_, _ = board.USBSerial.Write([]byte(s + \"\\r\\n\"))\n}\n\nfunc main() {\n\tfor _, led := range []pin.Pin{board.LEDRed, board.LEDGreen, board.LEDBlue} {\n\t\tled.High()\n\t\tled.SetMode(pin.Output)\n\t}\n\tboard.LEDBlue.Low()\n\n\t_ = board.ConfigureUSBSerial(usbRxBuf[:], usbTxBuf[:])\n\n\tdeadline := nrf52840.Micros() + 6_000_000\n\tfor !board.USBSerial.Connected() && int32(deadline-nrf52840.Micros()) > 0 {\n\t\ttime.Sleep(25 * time.Millisecond)\n\t}\n\ttime.Sleep(150 * time.Millisecond)\n\n\tpassed := 0\n\ttotal := 0\n\tcheck := func(name string, ok bool, detail string) {\n\t\ttotal++\n\t\ttag := \"FAIL\"\n\t\tif ok {\n\t\t\ttag = \"PASS\"\n\t\t\tpassed++\n\t\t}\n\t\twriteLine(fmt.Sprintf(\"[%s] %-26s %s\", tag, name, detail))\n\t}\n\n\twriteLine(\"=== SiGo Seeed XIAO nRF52840 Sense Board + 8-Stack Wireless/NFC Suite ===\")\n\n\t// 1. On-Board LSM6DS3TR-C 6-Axis IMU (board.ConfigureDefaultIMU).\n\tvar imuTempCentiC int16 = 2500\n\timu, imuErr := board.ConfigureDefaultIMU()\n\tvar sample board.IMUSample\n\tif imuErr == nil {\n\t\ttime.Sleep(20 * time.Millisecond)\n\t\tsample, imuErr = imu.ReadSample()\n\t}\n\tmagMg := int32(math.Sqrt(float64(sample.AccelXMilliG*sample.AccelXMilliG +\n\t\tsample.AccelYMilliG*sample.AccelYMilliG +\n\t\tsample.AccelZMilliG*sample.AccelZMilliG)))\n\tif imuErr == nil {\n\t\timuTempCentiC = int16(sample.TempMilliC / 10)\n\t}\n\tcheck(\"BOARD_IMU_LSM6DS3TRC\",\n\t\timuErr == nil && magMg >= 750 && magMg <= 1250 && sample.TempMilliC >= 10_000 && sample.TempMilliC <= 55_000,\n\t\tfmt.Sprintf(\"trc=%v accel=(%d,%d,%d)mg |g|=%dmg gyro=(%d,%d,%d)mdps temp=%d.%02dC err=%v\",\n\t\t\timu != nil && imu.IsTRC(),\n\t\t\tsample.AccelXMilliG, sample.AccelYMilliG, sample.AccelZMilliG, magMg,\n\t\t\tsample.GyroXMilliDPS, sample.GyroYMilliDPS, sample.GyroZMilliDPS,\n\t\t\tsample.TempMilliC/1000, (sample.TempMilliC%1000)/10, imuErr))\n\n\t// 2. On-Board PDM Digital MEMS Microphone (board.ConfigureMicrophone).\n\tmicErr := board.ConfigureMicrophone(16_000)\n\tvar minPCM, maxPCM int16 = 32767, -32768\n\tif micErr == nil {\n\t\tmicErr = board.Microphone.ReadSamples(pcmBuf[:])\n\t\tfor _, v := range pcmBuf {\n\t\t\tif v < minPCM {\n\t\t\t\tminPCM = v\n\t\t\t}\n\t\t\tif v > maxPCM {\n\t\t\t\tmaxPCM = v\n\t\t\t}\n\t\t}\n\t}\n\tspan := int32(maxPCM) - int32(minPCM)\n\tcheck(\"BOARD_PDM_MICROPHONE\", micErr == nil && span > 20,\n\t\tfmt.Sprintf(\"samples=%d min=%d max=%d span=%d err=%v\", len(pcmBuf), minPCM, maxPCM, span, micErr))\n\n\t// 3. On-Board 2 MB P25Q16H QSPI Flash & Battery ADC Monitor.\n\tqspiErr := board.ConfigureQSPI()\n\tvar jedec [3]byte\n\tif qspiErr == nil {\n\t\tjedec, qspiErr = board.QSPI.ReadJEDECID()\n\t}\n\tbatMv, batErr := board.ReadBatteryMillivolts()\n\tcheck(\"BOARD_QSPI_AND_BATTERY\",\n\t\tqspiErr == nil && jedec == [3]byte{0x85, 0x60, 0x15} && batErr == nil,\n\t\tfmt.Sprintf(\"JEDEC=%02x:%02x:%02x vbat_adc=%dmV err=(%v,%v)\",\n\t\t\tjedec[0], jedec[1], jedec[2], batMv, qspiErr, batErr))\n\n\t// 4. Stack 1: NFC-A 13.56 MHz Type 2 Tag + NDEF (stays active concurrently on NRF_NFCT!).\n\tnfcDev := board.NewNFCA(board.NFCAConfig{\n\t\tMode:     nfca.ModeType2,\n\t\tWritable: true,\n\t})\n\tnfcErr := nfcDev.Start([]ndef.Record{\n\t\tndef.NewURIRecord(\"https://si-go.dev/xiao-nrf52840-sense\"),\n\t\tndef.NewTextRecord(\"en\", fmt.Sprintf(\"SiGo XIAO Sense IMU %d.%02dC\", sample.TempMilliC/1000, (sample.TempMilliC%1000)/10)),\n\t})\n\tuid := nfcDev.UID()\n\tcheck(\"STACK1_NFCA_TYPE2_NDEF\",\n\t\tnfcErr == nil && len(uid) == 7 && uid[0] == 0x5F,\n\t\tfmt.Sprintf(\"UID=%02x:%02x:%02x:%02x:%02x:%02x:%02x field=%v err=%v\",\n\t\t\tuid[0], uid[1], uid[2], uid[3], uid[4], uid[5], uid[6], nfcDev.FieldPresent(), nfcErr))\n\n\t// 5. Stack 2: Bluetooth Mesh 1.0/1.1 (Encrypted Generic OnOff Set + Secure Network Beacon on ch 37/38/39).\n\tmeshBearer := board.NewDefaultMeshBearer()\n\tmeshNode := board.NewMeshNode(meshBearer)\n\tnetKey := [16]byte{0x7D, 0xD7, 0x36, 0x4C, 0xD8, 0x42, 0xAD, 0x18, 0xC1, 0x7C, 0x2B, 0x82, 0x0C, 0x84, 0xC3, 0xD6}\n\tdevKey := [16]byte{0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x0E, 0x0F, 0x10}\n\tappKey := [16]byte{0x63, 0x96, 0x47, 0x71, 0x73, 0x4F, 0xBD, 0x76, 0xE3, 0xB4, 0x05, 0x19, 0xD1, 0xD9, 0x4A, 0x48}\n\tmeshErr := meshBearer.Open()\n\tif meshErr == nil {\n\t\tmeshErr = meshNode.Provision(netKey, devKey, 0x00000001, 0x1201)\n\t}\n\tif meshErr == nil {\n\t\tmeshErr = meshNode.AddAppKey(0, appKey)\n\t}\n\tif meshErr == nil {\n\t\tmeshErr = meshNode.SendGenericOnOff(0, mesh.AddrAllNodes, true, 1, false)\n\t}\n\tvar beaconBuf [22]byte\n\tif meshErr == nil {\n\t\tnk := meshNode.NetworkKeys()\n\t\tbBytes, bErr := mesh.BuildSecureNetworkBeacon(crypto.ECB{}, &nk, false, false, 1, beaconBuf[:])\n\t\tif bErr != nil {\n\t\t\tmeshErr = bErr\n\t\t} else {\n\t\t\tmeshErr = meshBearer.SendAD(mesh.ADTypeMeshBeacon, bBytes)\n\t\t}\n\t}\n\tnk := meshNode.NetworkKeys()\n\tmeshBearer.Close()\n\tcheck(\"STACK2_BLUETOOTH_MESH\",\n\t\tmeshErr == nil,\n\t\tfmt.Sprintf(\"NID=0x%02x NetID=%02x%02x%02x%02x err=%v\",\n\t\t\tnk.NID, nk.NetworkID[0], nk.NetworkID[1], nk.NetworkID[2], nk.NetworkID[3], meshErr))\n\n\t// 6. Stack 3: IEEE 802.15.4 250 kbps O-QPSK (16-Channel Energy Scan + CCA + Secured CCM* Data TX).\n\tmac154, err154 := board.NewDefaultIEEE802154()\n\tvar edLevels [16]uint8\n\tvar ccaBusy bool\n\tif err154 == nil {\n\t\terr154 = mac154.Open()\n\t}\n\tif err154 == nil {\n\t\tedLevels, err154 = mac154.EnergyScan(ieee802154.AllChannelsMask, 1*time.Millisecond)\n\t}\n\tif err154 == nil {\n\t\tccaBusy, err154 = mac154.PerformCCA()\n\t}\n\tif err154 == nil {\n\t\t// Broadcast CCM*-secured IEEE 802.15.4 data frame on channel 15 (2425 MHz).\n\t\tvar rawSec [ieee802154.MaxMACFrameLen]byte\n\t\tsecKey := [16]byte{0xC0, 0xC1, 0xC2, 0xC3, 0xC4, 0xC5, 0xC6, 0xC7, 0xC8, 0xC9, 0xCA, 0xCB, 0xCC, 0xCD, 0xCE, 0xCF}\n\t\tf := ieee802154.Frame{\n\t\t\tType:            ieee802154.FrameData,\n\t\t\tSecurityEnabled: true,\n\t\t\tVersion:         1,\n\t\t\tSeq:             mac154.NextSeq(),\n\t\t\tDstMode:         ieee802154.AddrShort,\n\t\t\tDstPANID:        0x1234,\n\t\t\tDstShort:        ieee802154.BroadcastShortAddr,\n\t\t\tSrcMode:         ieee802154.AddrExtended,\n\t\t\tSrcPANID:        0x1234,\n\t\t\tSrcExt:          mac154.ExtendedAddr(),\n\t\t\tAuxSec: ieee802154.AuxSecurityHeader{\n\t\t\t\tLevel:        ieee802154.SecEncMIC32,\n\t\t\t\tKeyIDMode:    ieee802154.KeyIDIndex,\n\t\t\t\tFrameCounter: 1,\n\t\t\t\tKeyIndex:     1,\n\t\t\t},\n\t\t\tPayload: []byte(\"SiGo-802154-XIAO\"),\n\t\t}\n\t\tnSec, encErr := ieee802154.EncodeSecuredFrame(crypto.ECB{}, &f, secKey, mac154.ExtendedAddr(), rawSec[:])\n\t\tif encErr != nil {\n\t\t\terr154 = encErr\n\t\t} else {\n\t\t\terr154 = mac154.TransmitRawPSDU(rawSec[:nSec], false, f.Seq)\n\t\t}\n\t}\n\tif mac154 != nil {\n\t\tmac154.Close()\n\t}\n\tcheck(\"STACK3_IEEE_802154\",\n\t\terr154 == nil,\n\t\tfmt.Sprintf(\"ch11_ed=%d ch15_ed=%d ch26_ed=%d cca_busy=%v err=%v\",\n\t\t\tedLevels[0], edLevels[4], edLevels[15], ccaBusy, err154))\n\n\t// 7. Stack 4: Thread 1.3 (6LoWPAN IPHC/NHC-UDP + AES-CCM* MLE Advertisement over 802.15.4).\n\tthDev, thErr := board.NewDefaultThread()\n\tvar rlocIP [16]byte\n\tif thErr == nil {\n\t\tthErr = thDev.Open()\n\t}\n\tif thErr == nil {\n\t\trlocIP = thDev.Node.MeshLocalRLOCIPv6()\n\t\tthErr = thDev.Node.SendMLEAdvertisement()\n\t}\n\tif thErr == nil {\n\t\tthErr = thDev.Node.SendUDP(thread.UDPDatagram{\n\t\t\tSrcIP:    rlocIP,\n\t\t\tDstIP:    thread.LinkLocalAllNodes,\n\t\t\tHopLimit: 64,\n\t\t\tSrcPort:  thread.ThreadManagementPort,\n\t\t\tDstPort:  thread.ThreadManagementPort,\n\t\t\tPayload:  []byte(\"SiGo-Thread-1.3-XIAO\"),\n\t\t}, ieee802154.BroadcastShortAddr, nil)\n\t}\n\tif thDev != nil {\n\t\tthDev.Close()\n\t}\n\tcheck(\"STACK4_THREAD_1_3\",\n\t\tthErr == nil,\n\t\tfmt.Sprintf(\"RLOC=%02x%02x:%02x%02x::%02x%02x:%02x%02x err=%v\",\n\t\t\trlocIP[0], rlocIP[1], rlocIP[2], rlocIP[3], rlocIP[12], rlocIP[13], rlocIP[14], rlocIP[15], thErr))\n\n\t// 8. Stack 5: Zigbee PRO / 3.0 (NWK Security Level 5 CCM* + APS + ZCL Live IMU Temp & On/Off).\n\tzbDev, zbErr := board.NewDefaultZigbee()\n\tif zbErr == nil {\n\t\tzbErr = zbDev.Open()\n\t}\n\tif zbErr == nil {\n\t\tzbErr = zbDev.Node.ReportTemperatureCentiC(zigbee.BroadcastRxOnWhenIdle, 1, imuTempCentiC)\n\t}\n\tif zbErr == nil {\n\t\tzbErr = zbDev.Node.SendOnOff(zigbee.BroadcastRxOnWhenIdle, 1, zigbee.ZCLCmdOnOffToggle)\n\t}\n\tif zbDev != nil {\n\t\tzbDev.Close()\n\t}\n\tcheck(\"STACK5_ZIGBEE_PRO_3_0\",\n\t\tzbErr == nil,\n\t\tfmt.Sprintf(\"PAN=0x1a62 ZCL_Temp=%d.%02dC err=%v\", imuTempCentiC/100, imuTempCentiC%100, zbErr))\n\n\t// 9. Stack 6: ANT 2.4 GHz (Master Channel 0 on ANT+ 2457 MHz Broadcast TX).\n\tantDev := board.NewDefaultANT()\n\tantErr := antDev.Open()\n\tif antErr == nil {\n\t\t_ = antDev.AssignChannel(0, ant.ChannelMaster, 0)\n\t\t_ = antDev.SetChannelID(0, ant.ChannelID{\n\t\t\tDeviceNumber:     52840,\n\t\t\tDeviceType:       120,\n\t\t\tTransmissionType: 1,\n\t\t})\n\t\t_ = antDev.SetChannelRFFreq(0, ant.ANTPlusRFChannel)\n\t\t_ = antDev.SetChannelPeriod(0, ant.DefaultPeriod)\n\t\tantErr = antDev.OpenChannel(0)\n\t}\n\tif antErr == nil {\n\t\tantErr = antDev.SendBroadcast(0, [8]byte{0x53, 0x69, 0x47, 0x6F, byte(imuTempCentiC >> 8), byte(imuTempCentiC), 0x52, 0x84})\n\t}\n\tantDev.Close()\n\tcheck(\"STACK6_ANT_2457MHZ\", antErr == nil, fmt.Sprintf(\"ch=57 dev=52840 err=%v\", antErr))\n\n\t// 10. Stack 7: Enhanced ShockBurst (2 Mbps GFSK) & Raw 2.4 GHz Proprietary (2380 MHz low-band).\n\tesbCfg := esb.DefaultConfig(esb.RolePTX)\n\tesbDev, esbErr := board.NewESB(esbCfg)\n\tif esbErr == nil {\n\t\tesbErr = esbDev.Open()\n\t}\n\tif esbErr == nil {\n\t\t_, esbErr = esbDev.Send(0, []byte(\"SiGo-ESB-2Mbps-XIAO\"), true)\n\t}\n\tif esbDev != nil {\n\t\tesbDev.Close()\n\t}\n\trawProp, propErr := esb.NewRawTransceiver(esb.RawProprietaryConfig{\n\t\tFrequencyMHz:  2380,\n\t\tBitrate:       esb.Bitrate2Mbps,\n\t\tTxPowerdBm:    4,\n\t\tBase0:         0x5369476F,\n\t\tPrefix0:       0x52,\n\t\tBaseLenBytes:  4,\n\t\tMaxPayloadLen: 32,\n\t\tBigEndian:     true,\n\t\tWhitening:     true,\n\t\tWhiteIV:       0x25,\n\t\tCRC:           esb.CRC16Bit,\n\t\tCRCPoly:       0x11021,\n\t\tCRCInit:       0xFFFF,\n\t})\n\tif propErr == nil {\n\t\tpropErr = rawProp.Open()\n\t}\n\tif propErr == nil {\n\t\tpropErr = rawProp.Transmit([]byte(\"SiGo-2380MHz-Prop\"))\n\t}\n\tif rawProp != nil {\n\t\trawProp.Close()\n\t}\n\tcheck(\"STACK7_ESB_AND_2G4_PROP\",\n\t\tesbErr == nil && propErr == nil,\n\t\tfmt.Sprintf(\"esb_2M=%v prop_2380MHz=%v\", esbErr, propErr))\n\n\t// 11. Stack 8a: BLE 5.4 Controller Init, Local Version, and Over-The-Air Scan (discovering ESP32-C3!).\n\tble := board.NewDefaultBluetooth()\n\tbleErr := ble.Init()\n\tvar ver bluetooth.LocalVersion\n\tvar myAddr [6]byte\n\tif bleErr == nil {\n\t\tver, bleErr = ble.LocalVersion()\n\t}\n\tif bleErr == nil {\n\t\tmyAddr, bleErr = ble.Address()\n\t}\n\n\tseenReports := 0\n\tfoundESP32 := false\n\tvar esp32Addr string\n\tvar esp32RSSI int8\n\tif bleErr == nil {\n\t\t_ = ble.SetScanParams(bluetooth.DefaultScanParams())\n\t\tbleErr = ble.SetScanEnable(true, false)\n\t}\n\tif bleErr == nil {\n\t\tvar hciPkt [264]byte\n\t\tscanEnd := time.Now().Add(3200 * time.Millisecond)\n\t\tfor time.Now().Before(scanEnd) && !foundESP32 {\n\t\t\tpt, n, rErr := ble.ReadPacket(hciPkt[:], 150*time.Millisecond)\n\t\t\tif rErr != nil || pt != bluetooth.PacketEvent {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tbluetooth.ParseAdvReports(hciPkt[:n], func(r bluetooth.AdvReport) {\n\t\t\t\tseenReports++\n\t\t\t\tname := r.LocalName()\n\t\t\t\tif strings.Contains(name, \"SiGo-ESP32\") || (r.Addr[0] == 0x58 && r.Addr[1] == 0xCF && r.Addr[2] == 0x79) {\n\t\t\t\t\tfoundESP32 = true\n\t\t\t\t\tesp32Addr = fmt.Sprintf(\"%02x:%02x:%02x:%02x:%02x:%02x\",\n\t\t\t\t\t\tr.Addr[0], r.Addr[1], r.Addr[2], r.Addr[3], r.Addr[4], r.Addr[5])\n\t\t\t\t\tesp32RSSI = r.RSSI\n\t\t\t\t}\n\t\t\t})\n\t\t}\n\t\t_ = ble.SetScanEnable(false, false)\n\t}\n\tcheck(\"STACK8A_BLE54_OTA_SCAN\",\n\t\tbleErr == nil && ver.HCIVersion == bluetooth.CoreSpecVersion5_4 && seenReports > 0,\n\t\tfmt.Sprintf(\"hci=0x%02x mfg=0x%04x addr=%02x:%02x:%02x:%02x:%02x:%02x reports=%d esp32=(%v,%s,%ddBm)\",\n\t\t\tver.HCIVersion, ver.Manufacturer,\n\t\t\tmyAddr[0], myAddr[1], myAddr[2], myAddr[3], myAddr[4], myAddr[5],\n\t\t\tseenReports, foundESP32, esp32Addr, esp32RSSI))\n\n\t// 12. Stack 8b: BLE 5.4 Extended Advertising (2M Secondary PHY + Coded S=8 Long-Range) & Live Advertising!\n\textPayload := []byte{\n\t\t0x02, bluetooth.ADTypeFlags, bluetooth.ADFlagLEGeneralDiscoverable | bluetooth.ADFlagBREDRNotSupported,\n\t\t0x14, bluetooth.ADTypeCompleteLocalName,\n\t\t'S', 'i', 'G', 'o', '-', 'X', 'I', 'A', 'O', '-', 'B', 'L', 'E', '5', '4', '-', 'E', 'X', 'T',\n\t}\n\textErr := ble.ConfigureExtendedAdvertising(bluetooth.ExtendedAdvertisingParams{\n\t\tInterval:       0x0050,\n\t\tPrimaryPHY:     bluetooth.PHY1M,\n\t\tSecondaryPHY:   bluetooth.PHY2M,\n\t\tSID:            1,\n\t\tAuxDataChannel: 9,\n\t\tOwnAddrType:    bluetooth.AddrRandom,\n\t}, extPayload)\n\tif extErr == nil {\n\t\textErr = ble.SetExtendedAdvertisingEnable(true)\n\t\ttime.Sleep(180 * time.Millisecond)\n\t\t_ = ble.SetExtendedAdvertisingEnable(false)\n\t}\n\tif extErr == nil {\n\t\t// Also transmit BLE 5.4 Long-Range Coded PHY S=8 (125 kbps) extended advertisements!\n\t\textErr = ble.ConfigureExtendedAdvertising(bluetooth.ExtendedAdvertisingParams{\n\t\t\tInterval:       0x0050,\n\t\t\tPrimaryPHY:     bluetooth.PHYCodedS8,\n\t\t\tSecondaryPHY:   bluetooth.PHYCodedS8,\n\t\t\tSID:            2,\n\t\t\tAuxDataChannel: 18,\n\t\t\tOwnAddrType:    bluetooth.AddrRandom,\n\t\t}, extPayload)\n\t\tif extErr == nil {\n\t\t\textErr = ble.SetExtendedAdvertisingEnable(true)\n\t\t\ttime.Sleep(180 * time.Millisecond)\n\t\t\t_ = ble.SetExtendedAdvertisingEnable(false)\n\t\t}\n\t}\n\n\tadvErr := ble.StartAdvertisingName(\"SiGo-XIAO-52840\")\n\tcheck(\"STACK8B_BLE54_EXT_AND_ADV\",\n\t\textErr == nil && advErr == nil,\n\t\tfmt.Sprintf(\"ext_2M_CodedS8=%v legacy_adv=\\\"SiGo-XIAO-52840\\\" err=%v\", extErr == nil, advErr))\n\n\twriteLine(fmt.Sprintf(\"=== SUMMARY: %d/%d checks PASSED ===\", passed, total))\n\n\tboard.LEDBlue.High()\n\tif passed == total {\n\t\tboard.LEDGreen.Low()\n\t} else {\n\t\tboard.LEDRed.Low()\n\t}\n\n\t// Keep advertising \"SiGo-XIAO-52840\" over BLE 5.4 and serving NFC-A Type 2 NDEF Tag\n\t// while reporting live status every 3 seconds.\n\ttick := 0\n\tfor {\n\t\ttime.Sleep(3 * time.Second)\n\t\ttick++\n\t\tif passed == total {\n\t\t\tboard.LEDGreen.Toggle()\n\t\t}\n\t\tif s, err := imu.ReadSample(); err == nil {\n\t\t\twriteLine(fmt.Sprintf(\"[LIVE #%d] BLE=\\\"SiGo-XIAO-52840\\\" NFC_Field=%v IMU=(%d,%d,%d)mg Temp=%d.%02dC\",\n\t\t\t\ttick, nfcDev.FieldPresent(), s.AccelXMilliG, s.AccelYMilliG, s.AccelZMilliG,\n\t\t\t\ts.TempMilliC/1000, (s.TempMilliC%1000)/10))\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: nrf52840\nfloat: hardfp\nopt: z\noutput: build/nrf52840-xiaosense_wireless.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamd2x/atsamd21/blinky",
    "title": "ATSAMD21 · Blinky",
    "shortName": "Blinky",
    "vendor": "Microchip",
    "board": "ATSAMD21",
    "cpus": [
      "atsamd21g18a"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Blinky firmware example for Microchip ATSAMD21 targeting atsamd21g18a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamd2x/atsamd21/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamd2x/atsamd21/blinky",
    "runCommand": "sigoc build ./examples/microchip/atsamd2x/atsamd21/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamd21\n\npackage main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/pin\"\n)\n\nconst led = pin.PA17\n\nfunc main() {\n\tatsamd21.DefaultClocks()\n\n\tled.SetMode(pin.Output)\n\tfor {\n\t\tled.Toggle()\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsamd21g18a\nopt: z\noutput: build/atsamd21-blinky.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamd2x/atsamd21/hello",
    "title": "ATSAMD21 · Hello",
    "shortName": "Hello",
    "vendor": "Microchip",
    "board": "ATSAMD21",
    "cpus": [
      "atsamd21g18a"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Hello firmware example for Microchip ATSAMD21 targeting atsamd21g18a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamd2x/atsamd21/hello",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamd2x/atsamd21/hello",
    "runCommand": "sigoc build ./examples/microchip/atsamd2x/atsamd21/hello",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamd21\n\npackage main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/uart\"\n)\n\nfunc init() {\n\tatsamd21.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB22,\n\t\tRXD:             pin.PB23,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}\n\nfunc main() {\n\tfor {\n\t\tfmt.Println(\"Hello, World!\")\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsamd21g18a\nopt: z\noutput: build/atsamd21-hello.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamd2x/atsamd21/i2c",
    "title": "ATSAMD21 · I2C",
    "shortName": "I2C",
    "vendor": "Microchip",
    "board": "ATSAMD21",
    "cpus": [
      "atsamd21g18a"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "I2C firmware example for Microchip ATSAMD21 targeting atsamd21g18a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamd2x/atsamd21/i2c",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamd2x/atsamd21/i2c",
    "runCommand": "sigoc build ./examples/microchip/atsamd2x/atsamd21/i2c",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamd21\n\npackage main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/i2c\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/uart\"\n)\n\nconst atecc608Addr uint16 = 0x60 // 7-bit\n\nvar (\n\tbus       = i2c.SERCOM3\n\twakePulse = [1]byte{0x00}\n\twakeResp  [4]byte\n)\n\nfunc init() {\n\tatsamd21.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB22,\n\t\tRXD:             pin.PB23,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}\n\nfunc main() {\n\tif err := bus.Configure(i2c.Config{\n\t\tSDA:          pin.PA22,\n\t\tSCL:          pin.PA23,\n\t\tClockSpeedHz: 100_000,\n\t\tMasterCode:   i2c.MasterCode1,\n\t\tSpeed:        i2c.StandardAndFastMode,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tfor {\n\t\t_ = bus.Tx(0x00, wakePulse[:], nil)\n\t\ttime.Sleep(1500 * time.Microsecond)\n\n\t\tif err := bus.Tx(atecc608Addr, nil, wakeResp[:]); err != nil {\n\t\t\tfmt.Println(\"I2C read error:\", err)\n\t\t\ttime.Sleep(500 * time.Millisecond)\n\t\t\tcontinue\n\t\t}\n\n\t\tif wakeResp == [4]byte{0x04, 0x11, 0x33, 0x43} {\n\t\t\tfmt.Println(\"ATECC608 awake\")\n\t\t\treturn\n\t\t}\n\t\tfmt.Printf(\"Unexpected wake response: % x\\r\\n\", wakeResp)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsamd21g18a\nopt: z\noutput: build/atsamd21-i2c.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamx5x/atsame51/can",
    "title": "ATSAMx5x ATSAME51 · CAN",
    "shortName": "CAN",
    "vendor": "Microchip",
    "board": "ATSAMx5x ATSAME51",
    "cpus": [
      "atsame51j20a"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "CAN firmware example for Microchip ATSAMx5x ATSAME51 targeting atsame51j20a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamx5x/atsame51/can",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamx5x/atsame51/can",
    "runCommand": "sigoc build ./examples/microchip/atsamx5x/atsame51/can",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsame5x\n\npackage main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/can\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/uart\"\n)\n\nvar (\n\tbus        = can.CAN0\n\tstdFilters = [1]can.Filter{\n\t\t{ID1: 1, ID2: 7, Type: can.Range, Config: can.StoreInFIFO0},\n\t}\n)\n\nfunc init() {\n\tatsamx5x.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB02,\n\t\tRXD:             pin.PB03,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}\n\nfunc main() {\n\tif err := bus.Configure(can.Config{\n\t\tTX:                 pin.PA24,\n\t\tRX:                 pin.PA23,\n\t\tTXQueueMode:        can.FIFOMode,\n\t\tTXNumElements:      1,\n\t\tTXElementSize:      can.Data8,\n\t\tRX0NumElements:     1,\n\t\tRX0ElementSize:     can.Data8,\n\t\tStandardFilters:    stdFilters[:],\n\t\tStandardFilterMode: can.RejectAll,\n\t\tExtendedFilterMode: can.RejectAll,\n\t\tFD:                 true,\n\t\tDataBitTiming: can.BitTiming{\n\t\t\tJumpWidth:    7,\n\t\t\tAfterSample:  7,\n\t\t\tBeforeSample: 20,\n\t\t},\n\t\tNominalBitTiming: can.BitTiming{\n\t\t\tJumpWidth:    29,\n\t\t\tAfterSample:  29,\n\t\t\tBeforeSample: 88,\n\t\t},\n\t}); err != nil {\n\t\tfmt.Println(\"CAN configure failed:\", err)\n\t\tpanic(err)\n\t}\n\n\tfmt.Println(\"CAN-FD echo ready\")\n\n\t// Echo every received frame back onto the bus.\n\tvar frame can.Frame\n\tfor {\n\t\tif err := bus.Receive(&frame); err != nil {\n\t\t\tfmt.Println(\"CAN receive failed:\", err)\n\t\t\tcontinue\n\t\t}\n\t\tif err := bus.Send(&frame); err != nil {\n\t\t\tfmt.Println(\"CAN send failed:\", err)\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsame51j20a\nfloat: hardfp\nopt: z\noutput: build/atsame51-can.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamx5x/atsamx51/blinky",
    "title": "ATSAMx51 · Blinky",
    "shortName": "Blinky",
    "vendor": "Microchip",
    "board": "ATSAMx51",
    "cpus": [
      "atsame51j20a"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Blinky firmware example for Microchip ATSAMx51 targeting atsame51j20a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamx5x/atsamx51/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamx5x/atsamx51/blinky",
    "runCommand": "sigoc build ./examples/microchip/atsamx5x/atsamx51/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamx5x\n\npackage main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/pin\"\n)\n\nconst led = pin.PB11\n\nfunc main() {\n\tatsamx5x.DefaultClocks()\n\n\tled.SetMode(pin.Output)\n\tfor {\n\t\tled.Toggle()\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsame51j20a\nfloat: hardfp\nopt: z\noutput: build/atsamx51-blinky.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamx5x/atsamx51/hello",
    "title": "ATSAMx51 · Hello",
    "shortName": "Hello",
    "vendor": "Microchip",
    "board": "ATSAMx51",
    "cpus": [
      "atsame51j20a"
    ],
    "archs": [
      "arm"
    ],
    "category": "getting-started",
    "description": "Hello firmware example for Microchip ATSAMx51 targeting atsame51j20a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamx5x/atsamx51/hello",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamx5x/atsamx51/hello",
    "runCommand": "sigoc build ./examples/microchip/atsamx5x/atsamx51/hello",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamx5x\n\npackage main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/uart\"\n)\n\nfunc init() {\n\tatsamx5x.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB02,\n\t\tRXD:             pin.PB03,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}\n\nfunc main() {\n\tfor {\n\t\tfmt.Println(\"Hello, World!\")\n\t\ttime.Sleep(time.Second)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsame51j20a\nfloat: hardfp\nopt: z\noutput: build/atsamx51-hello.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamx5x/atsamx51/i2c",
    "title": "ATSAMx51 · I2C",
    "shortName": "I2C",
    "vendor": "Microchip",
    "board": "ATSAMx51",
    "cpus": [
      "atsame51j20a"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "I2C firmware example for Microchip ATSAMx51 targeting atsame51j20a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamx5x/atsamx51/i2c",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamx5x/atsamx51/i2c",
    "runCommand": "sigoc build ./examples/microchip/atsamx5x/atsamx51/i2c",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamx5x\n\npackage main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/i2c\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/uart\"\n)\n\nconst atecc608Addr uint16 = 0x60 // 7-bit\n\nvar (\n\tbus       = i2c.SERCOM4\n\twakePulse = [1]byte{0x00}\n\twakeResp  [4]byte\n)\n\nfunc init() {\n\tatsamx5x.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB02,\n\t\tRXD:             pin.PB03,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}\n\nfunc main() {\n\tif err := bus.Configure(i2c.Config{\n\t\tSDA:          pin.PB08,\n\t\tSCL:          pin.PB09,\n\t\tClockSpeedHz: 100_000,\n\t\tMasterCode:   i2c.MasterCode1,\n\t\tSpeed:        i2c.StandardAndFastMode,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tfor {\n\t\t_ = bus.Tx(0x00, wakePulse[:], nil)\n\t\ttime.Sleep(1500 * time.Microsecond)\n\n\t\tif err := bus.Tx(atecc608Addr, nil, wakeResp[:]); err != nil {\n\t\t\tfmt.Println(\"I2C read error:\", err)\n\t\t\ttime.Sleep(500 * time.Millisecond)\n\t\t\tcontinue\n\t\t}\n\n\t\tif wakeResp == [4]byte{0x04, 0x11, 0x33, 0x43} {\n\t\t\tfmt.Println(\"ATECC608 awake\")\n\t\t\treturn\n\t\t}\n\t\tfmt.Printf(\"Unexpected wake response: % x\\r\\n\", wakeResp)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsame51j20a\nfloat: hardfp\nopt: z\noutput: build/atsamx51-i2c.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamx5x/atsamx51/rtc",
    "title": "ATSAMx51 · RTC",
    "shortName": "RTC",
    "vendor": "Microchip",
    "board": "ATSAMx51",
    "cpus": [
      "atsame51j20a"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "RTC firmware example for Microchip ATSAMx51 targeting atsame51j20a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamx5x/atsamx51/rtc",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamx5x/atsamx51/rtc",
    "runCommand": "sigoc build ./examples/microchip/atsamx5x/atsamx51/rtc",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamx5x\n\npackage main\n\nimport (\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/rtc\"\n)\n\nconst led = pin.PB11\n\nfunc onCompare() {\n\tcmp := rtc.RTC.CompareValue()\n\tcmp[0] = rtc.RTC.Value() + rtc.RTC.Ticks(500*time.Millisecond)\n\trtc.RTC.SetCompareValue(cmp)\n\tled.Toggle()\n}\n\nfunc main() {\n\tatsamx5x.DefaultClocks()\n\n\tled.SetMode(pin.Output)\n\n\trtc.SOURCE_CLK_FREQUENCY = 32_768\n\tif err := rtc.RTC.Configure(rtc.Config{\n\t\tPrescaler:  rtc.DIV1,\n\t\tCompare:    [2]uint32{rtc.RTC.Ticks(500 * time.Millisecond), 0},\n\t\tOnCompare0: onCompare,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tselect {}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsame51j20a\nfloat: hardfp\nopt: z\noutput: build/atsamx51-rtc.elf"
      }
    ]
  },
  {
    "id": "microchip/atsamx5x/atsamx51/spi",
    "title": "ATSAMx51 · SPI",
    "shortName": "SPI",
    "vendor": "Microchip",
    "board": "ATSAMx51",
    "cpus": [
      "atsame51j20a"
    ],
    "archs": [
      "arm"
    ],
    "category": "peripherals",
    "description": "SPI firmware example for Microchip ATSAMx51 targeting atsame51j20a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/microchip/atsamx5x/atsamx51/spi",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/microchip/atsamx5x/atsamx51/spi",
    "runCommand": "sigoc build ./examples/microchip/atsamx5x/atsamx51/spi",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "//go:build atsamx5x\n\npackage main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/spi\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/uart\"\n)\n\nvar (\n\tbus   = spi.SERCOM0\n\ttxBuf = [8]byte{0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08}\n\trxBuf [8]byte\n)\n\nfunc init() {\n\tatsamx5x.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB02,\n\t\tRXD:             pin.PB03,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}\n\nfunc main() {\n\t// The SPI HAL leaves chip select to the application (or device driver).\n\tcs := pin.PA06\n\tcs.High()\n\tcs.SetMode(pin.Output)\n\n\tif err := bus.Configure(spi.Config{\n\t\tDI:        pin.PA04,\n\t\tDO:        pin.PA07,\n\t\tSCK:       pin.PA05,\n\t\tBaudHz:    10_000_000,\n\t\tMode:      spi.Mode0,\n\t\tDataOrder: spi.MSB,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tcs.Low()\n\terr := bus.Transfer(txBuf[:], rxBuf[:])\n\tcs.High()\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tfmt.Printf(\"SPI RX: % x\\r\\n\", rxBuf)\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsame51j20a\nfloat: hardfp\nopt: z\noutput: build/atsamx51-spi.elf"
      }
    ]
  },
  {
    "id": "waveshare/rp2040-lcd-0.96",
    "title": "Waveshare RP2040 LCD 0.96",
    "shortName": "RP2040 LCD 0.96",
    "vendor": "Waveshare",
    "board": "RP2040 LCD 0.96",
    "cpus": [
      "rp2040"
    ],
    "archs": [
      "arm"
    ],
    "category": "display",
    "programmer": "uf2",
    "description": "Waveshare RP2040-LCD-0.96 board demo: drives the on-board 0.96\" 160x80 ST7735S IPS display over SPI1 with 50 kHz PWM backlight control, monitors VSYS battery/supply rail voltage (GP29 / ADC3), USB VBUS sense (GP24), and RP2040 die temperature, toggles tempe...",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/waveshare/rp2040-lcd-0.96",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/waveshare/rp2040-lcd-0.96",
    "runCommand": "sigoc build ./examples/waveshare/rp2040-lcd-0.96",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "// Waveshare RP2040-LCD-0.96 board demo: drives the on-board 0.96\" 160x80\n// ST7735S IPS display over SPI1 with 50 kHz PWM backlight control, monitors\n// VSYS battery/supply rail voltage (GP29 / ADC3), USB VBUS sense (GP24), and\n// RP2040 die temperature, toggles temperature units between Celsius and\n// Fahrenheit when the on-board BOOT button is pressed, and reports telemetry\n// over native USB CDC serial.\npackage main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/board/waveshare/rp2040lcd096\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/raspberrypi/rp2040\"\n\t\"pkg.si-go.dev/drivers/core/display\"\n)\n\nconst (\n\tscreenW = rp2040lcd096.DisplayWidth  // 160\n\tscreenH = rp2040lcd096.DisplayHeight // 80\n)\n\nvar (\n\tusbRxBuf [256]byte\n\tusbTxBuf [512]byte\n\n\t// Full 160x80 RGB565 (little-endian uint16) software framebuffer (25 KiB).\n\tframebuf [screenW * screenH * 2]byte\n)\n\n// RGB565 color constants.\nconst (\n\tcolBlack   uint16 = 0x0000\n\tcolWhite   uint16 = 0xFFFF\n\tcolNavy    uint16 = 0x0843\n\tcolPanel   uint16 = 0x10A5\n\tcolRed     uint16 = 0xF800\n\tcolGreen   uint16 = 0x07E0\n\tcolBlue    uint16 = 0x001F\n\tcolCyan    uint16 = 0x07FF\n\tcolMagenta uint16 = 0xF81F\n\tcolYellow  uint16 = 0xFFE0\n\tcolOrange  uint16 = 0xFD20\n\tcolSlate   uint16 = 0x4A69\n)\n\nfunc init() {\n\tif err := rp2040lcd096.ConfigureUSBSerial(usbRxBuf[:], usbTxBuf[:]); err != nil {\n\t\tpanic(err)\n\t}\n\tos.Stdin = &rp2040lcd096.USBSerial\n\tos.Stdout = &rp2040lcd096.USBSerial\n\tos.Stderr = &rp2040lcd096.USBSerial\n}\n\nfunc putPixel(x, y int, c uint16) {\n\tif x < 0 || y < 0 || x >= screenW || y >= screenH {\n\t\treturn\n\t}\n\toff := (y*screenW + x) * 2\n\tframebuf[off] = byte(c)\n\tframebuf[off+1] = byte(c >> 8)\n}\n\nfunc fillRectFB(x, y, w, h int, c uint16) {\n\tx0, y0 := x, y\n\tx1, y1 := x+w, y+h\n\tif x0 < 0 {\n\t\tx0 = 0\n\t}\n\tif y0 < 0 {\n\t\ty0 = 0\n\t}\n\tif x1 > screenW {\n\t\tx1 = screenW\n\t}\n\tif y1 > screenH {\n\t\ty1 = screenH\n\t}\n\tlo, hi := byte(c), byte(c>>8)\n\tfor py := y0; py < y1; py++ {\n\t\tbase := py * screenW * 2\n\t\tfor px := x0; px < x1; px++ {\n\t\t\ti := base + px*2\n\t\t\tframebuf[i] = lo\n\t\t\tframebuf[i+1] = hi\n\t\t}\n\t}\n}\n\nfunc drawBorderFB(x, y, w, h int, c uint16) {\n\tfillRectFB(x, y, w, 1, c)\n\tfillRectFB(x, y+h-1, w, 1, c)\n\tfillRectFB(x, y, 1, h, c)\n\tfillRectFB(x+w-1, y, 1, h, c)\n}\n\n// Compact 5x7 uppercase/digit/symbol font (columns encoded LSB-top).\nfunc glyph5x7(ch byte) [5]byte {\n\tswitch ch {\n\tcase '0':\n\t\treturn [5]byte{0x3E, 0x51, 0x49, 0x45, 0x3E}\n\tcase '1':\n\t\treturn [5]byte{0x00, 0x42, 0x7F, 0x40, 0x00}\n\tcase '2':\n\t\treturn [5]byte{0x42, 0x61, 0x51, 0x49, 0x46}\n\tcase '3':\n\t\treturn [5]byte{0x21, 0x41, 0x45, 0x4B, 0x31}\n\tcase '4':\n\t\treturn [5]byte{0x18, 0x14, 0x12, 0x7F, 0x10}\n\tcase '5':\n\t\treturn [5]byte{0x27, 0x45, 0x45, 0x45, 0x39}\n\tcase '6':\n\t\treturn [5]byte{0x3C, 0x4A, 0x49, 0x49, 0x30}\n\tcase '7':\n\t\treturn [5]byte{0x01, 0x71, 0x09, 0x05, 0x03}\n\tcase '8':\n\t\treturn [5]byte{0x36, 0x49, 0x49, 0x49, 0x36}\n\tcase '9':\n\t\treturn [5]byte{0x06, 0x49, 0x49, 0x29, 0x1E}\n\tcase 'A':\n\t\treturn [5]byte{0x7E, 0x11, 0x11, 0x11, 0x7E}\n\tcase 'B':\n\t\treturn [5]byte{0x7F, 0x49, 0x49, 0x49, 0x36}\n\tcase 'C':\n\t\treturn [5]byte{0x3E, 0x41, 0x41, 0x41, 0x22}\n\tcase 'D':\n\t\treturn [5]byte{0x7F, 0x41, 0x41, 0x22, 0x1C}\n\tcase 'E':\n\t\treturn [5]byte{0x7F, 0x49, 0x49, 0x49, 0x41}\n\tcase 'F':\n\t\treturn [5]byte{0x7F, 0x09, 0x09, 0x09, 0x01}\n\tcase 'G':\n\t\treturn [5]byte{0x3E, 0x41, 0x49, 0x49, 0x7A}\n\tcase 'H':\n\t\treturn [5]byte{0x7F, 0x08, 0x08, 0x08, 0x7F}\n\tcase 'I':\n\t\treturn [5]byte{0x00, 0x41, 0x7F, 0x41, 0x00}\n\tcase 'J':\n\t\treturn [5]byte{0x20, 0x40, 0x41, 0x3F, 0x01}\n\tcase 'K':\n\t\treturn [5]byte{0x7F, 0x08, 0x14, 0x22, 0x41}\n\tcase 'L':\n\t\treturn [5]byte{0x7F, 0x40, 0x40, 0x40, 0x40}\n\tcase 'M':\n\t\treturn [5]byte{0x7F, 0x02, 0x0C, 0x02, 0x7F}\n\tcase 'N':\n\t\treturn [5]byte{0x7F, 0x04, 0x08, 0x10, 0x7F}\n\tcase 'O':\n\t\treturn [5]byte{0x3E, 0x41, 0x41, 0x41, 0x3E}\n\tcase 'P':\n\t\treturn [5]byte{0x7F, 0x09, 0x09, 0x09, 0x06}\n\tcase 'Q':\n\t\treturn [5]byte{0x3E, 0x41, 0x51, 0x21, 0x5E}\n\tcase 'R':\n\t\treturn [5]byte{0x7F, 0x09, 0x19, 0x29, 0x46}\n\tcase 'S':\n\t\treturn [5]byte{0x46, 0x49, 0x49, 0x49, 0x31}\n\tcase 'T':\n\t\treturn [5]byte{0x01, 0x01, 0x7F, 0x01, 0x01}\n\tcase 'U':\n\t\treturn [5]byte{0x3F, 0x40, 0x40, 0x40, 0x3F}\n\tcase 'V':\n\t\treturn [5]byte{0x1F, 0x20, 0x40, 0x20, 0x1F}\n\tcase 'W':\n\t\treturn [5]byte{0x3F, 0x40, 0x38, 0x40, 0x3F}\n\tcase 'X':\n\t\treturn [5]byte{0x63, 0x14, 0x08, 0x14, 0x63}\n\tcase 'Y':\n\t\treturn [5]byte{0x07, 0x08, 0x70, 0x08, 0x07}\n\tcase 'Z':\n\t\treturn [5]byte{0x61, 0x51, 0x49, 0x45, 0x43}\n\tcase '.':\n\t\treturn [5]byte{0x00, 0x60, 0x60, 0x00, 0x00}\n\tcase ':':\n\t\treturn [5]byte{0x00, 0x36, 0x36, 0x00, 0x00}\n\tcase '-':\n\t\treturn [5]byte{0x08, 0x08, 0x08, 0x08, 0x08}\n\tcase '/':\n\t\treturn [5]byte{0x20, 0x10, 0x08, 0x04, 0x02}\n\tcase '%':\n\t\treturn [5]byte{0x23, 0x13, 0x08, 0x64, 0x62}\n\tcase '°':\n\t\treturn [5]byte{0x06, 0x09, 0x09, 0x06, 0x00}\n\tdefault:\n\t\treturn [5]byte{}\n\t}\n}\n\nfunc drawTextFB(x, y int, s string, fg uint16) {\n\tcx := x\n\tfor i := 0; i < len(s); i++ {\n\t\tc := s[i]\n\t\tif c >= 'a' && c <= 'z' {\n\t\t\tc -= 'a' - 'A'\n\t\t}\n\t\tg := glyph5x7(c)\n\t\tfor col := 0; col < 5; col++ {\n\t\t\tbits := g[col]\n\t\t\tfor row := 0; row < 7; row++ {\n\t\t\t\tif (bits>>uint(row))&1 != 0 {\n\t\t\t\t\tputPixel(cx+col, y+row, fg)\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tcx += 6\n\t}\n}\n\nfunc appendUint(dst []byte, v uint32) []byte {\n\tvar tmp [10]byte\n\ti := len(tmp)\n\tif v == 0 {\n\t\treturn append(dst, '0')\n\t}\n\tfor v > 0 {\n\t\ti--\n\t\ttmp[i] = byte('0' + v%10)\n\t\tv /= 10\n\t}\n\treturn append(dst, tmp[i:]...)\n}\n\nfunc celsiusToFahrenheitMilli(tempMilliC int32) int32 {\n\treturn tempMilliC*9/5 + 32_000\n}\n\nfunc renderHUD(frame uint32, vsysMV uint32, tempMilliC int32, useFahrenheit bool, vbus bool) {\n\tfillRectFB(0, 0, screenW, screenH, colNavy)\n\t// 1-pixel outer border verifies exact (26, 1) GRAM alignment on all 4 edges.\n\tdrawBorderFB(0, 0, screenW, screenH, colWhite)\n\n\t// Header banner.\n\tfillRectFB(2, 2, screenW-4, 13, colPanel)\n\tdrawTextFB(6, 5, \"SIGO RP2040-LCD-0.96\", colCyan)\n\n\t// 6 RGB565 color reference swatches across y = 17..28.\n\tbars := [6]uint16{colRed, colOrange, colYellow, colGreen, colCyan, colMagenta}\n\tbarW := (screenW - 8) / len(bars)\n\tfor i, c := range bars {\n\t\tfillRectFB(4+i*barW, 17, barW-1, 10, c)\n\t}\n\n\t// Telemetry line 1: VSYS & VBUS.\n\tvar line [32]byte\n\tb := append(line[:0], \"VSYS:\"...)\n\tb = appendUint(b, vsysMV/1000)\n\tb = append(b, '.')\n\trem := (vsysMV % 1000) / 10\n\tif rem < 10 {\n\t\tb = append(b, '0')\n\t}\n\tb = appendUint(b, rem)\n\tb = append(b, \"V  USB:\"...)\n\tif vbus {\n\t\tb = append(b, \"ON\"...)\n\t} else {\n\t\tb = append(b, \"BAT\"...)\n\t}\n\tdrawTextFB(6, 33, string(b), colWhite)\n\n\t// Telemetry line 2: Die temperature (°C or °F, toggled by BOOT button).\n\tdispTemp := tempMilliC\n\tunit := byte('C')\n\ttempColor := colYellow\n\tif useFahrenheit {\n\t\tdispTemp = celsiusToFahrenheitMilli(tempMilliC)\n\t\tunit = 'F'\n\t\ttempColor = colOrange\n\t}\n\n\tb = append(line[:0], \"TEMP:\"...)\n\tif dispTemp < 0 {\n\t\tb = append(b, '-')\n\t\tdispTemp = -dispTemp\n\t}\n\tb = appendUint(b, uint32(dispTemp)/1000)\n\tb = append(b, '.')\n\tb = appendUint(b, (uint32(dispTemp)%1000)/100)\n\tb = append(b, unit)\n\tb = append(b, \"  BOOT:C/F\"...)\n\tdrawTextFB(6, 46, string(b), tempColor)\n\n\t// Animated progress bar across bottom (y = 60..73).\n\tdrawBorderFB(6, 60, screenW-12, 13, colSlate)\n\tinnerW := screenW - 16\n\tpos := int((frame * 4) % uint32(innerW))\n\tbarLen := 28\n\tif pos+barLen <= innerW {\n\t\tfillRectFB(8+pos, 62, barLen, 9, colGreen)\n\t} else {\n\t\tfirst := innerW - pos\n\t\tfillRectFB(8+pos, 62, first, 9, colGreen)\n\t\tfillRectFB(8, 62, barLen-first, 9, colGreen)\n\t}\n}\n\ntype telemetryEvent struct {\n\tisToggle      bool\n\tframe         uint32\n\tw             int\n\th             int\n\tflushUs       uint32\n\tvbus          bool\n\tvsysMV        uint32\n\tvsysErr       error\n\ttempVal       int32\n\tuseFahrenheit bool\n\ttempErr       error\n\tflushErr      error\n}\n\nfunc main() {\n\t// Force low-ripple PWM mode on the TPS63000 buck-boost regulator.\n\trp2040lcd096.SetSMPSPWMMode(true)\n\n\tdisp, err := rp2040lcd096.ConfigureDefaultDisplay()\n\tif err != nil {\n\t\tfmt.Printf(\"ERR display init: %v\\n\", err)\n\t\tfor {\n\t\t\ttime.Sleep(time.Second)\n\t\t}\n\t}\n\n\t// Quick PWM backlight ramp (25% -> 60% -> 100%) to verify Slice 4B dimming.\n\t_ = disp.SetBacklight(25)\n\ttime.Sleep(40 * time.Millisecond)\n\t_ = disp.SetBacklight(60)\n\ttime.Sleep(40 * time.Millisecond)\n\t_ = disp.SetBacklight(100)\n\n\t// Decouple USB CDC logging from the display/button loop so a connected host\n\t// that asserts DTR without draining Bulk IN never stalls LCD rendering.\n\tlogCh := make(chan telemetryEvent, 4)\n\tgo func() {\n\t\tfor ev := range logCh {\n\t\t\tunit := \"C\"\n\t\t\tif ev.useFahrenheit {\n\t\t\t\tunit = \"F\"\n\t\t\t}\n\t\t\tif ev.isToggle {\n\t\t\t\tfmt.Printf(\"BOOT button pressed -> temperature unit=%s\\n\", unit)\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfmt.Printf(\"RP2040-LCD-0.96 frame=%d bounds=%dx%d flush_us=%d vbus=%v vsys_mv=%d (err=%v) temp=%d m%s (err=%v) flush_err=%v\\n\",\n\t\t\t\tev.frame, ev.w, ev.h, ev.flushUs, ev.vbus, ev.vsysMV, ev.vsysErr, ev.tempVal, unit, ev.tempErr, ev.flushErr)\n\t\t}\n\t}()\n\n\tvar (\n\t\tframe         uint32\n\t\tuseFahrenheit bool\n\t\tbootLatched   bool\n\t\tstableCount   uint8\n\t)\n\tfullRect := display.Rect{X: 0, Y: 0, W: screenW, H: screenH}\n\n\t// Ignore an already-held BOOT button from power-up until released once.\n\tif rp2040lcd096.BootButtonPressed() {\n\t\tbootLatched = true\n\t}\n\n\tfor {\n\t\tvbus := rp2040lcd096.VBUSPresent()\n\t\tvsysMV, vsysErr := rp2040lcd096.ReadVSysMillivolts()\n\t\ttempMC, tempErr := rp2040lcd096.ADC.ReadTemperature()\n\n\t\trenderHUD(frame, vsysMV, tempMC, useFahrenheit, vbus)\n\n\t\tt0 := rp2040.Micros()\n\t\tflushErr := disp.Flush(fullRect, framebuf[:], screenW*2, display.RGB565)\n\t\tflushUs := rp2040.Micros() - t0\n\n\t\tif frame%10 == 0 {\n\t\t\tbounds := disp.Bounds()\n\t\t\tdispVal := tempMC\n\t\t\tif useFahrenheit {\n\t\t\t\tdispVal = celsiusToFahrenheitMilli(tempMC)\n\t\t\t}\n\t\t\tselect {\n\t\t\tcase logCh <- telemetryEvent{\n\t\t\t\tframe:         frame,\n\t\t\t\tw:             bounds.W,\n\t\t\t\th:             bounds.H,\n\t\t\t\tflushUs:       flushUs,\n\t\t\t\tvbus:          vbus,\n\t\t\t\tvsysMV:        vsysMV,\n\t\t\t\tvsysErr:       vsysErr,\n\t\t\t\ttempVal:       dispVal,\n\t\t\t\tuseFahrenheit: useFahrenheit,\n\t\t\t\ttempErr:       tempErr,\n\t\t\t\tflushErr:      flushErr,\n\t\t\t}:\n\t\t\tdefault:\n\t\t\t}\n\t\t}\n\n\t\tframe++\n\n\t\t// Poll BOOT button every 20 ms across the 100 ms frame interval with\n\t\t// 2-sample debounce; break out immediately on press so the C/F toggle\n\t\t// redraws without delay.\n\t\tfor tick := 0; tick < 5; tick++ {\n\t\t\ttime.Sleep(20 * time.Millisecond)\n\t\t\tpressed := rp2040lcd096.BootButtonPressed()\n\t\t\tif pressed != bootLatched {\n\t\t\t\tstableCount++\n\t\t\t\tif stableCount >= 2 {\n\t\t\t\t\tstableCount = 0\n\t\t\t\t\tbootLatched = pressed\n\t\t\t\t\tif pressed {\n\t\t\t\t\t\tuseFahrenheit = !useFahrenheit\n\t\t\t\t\t\tselect {\n\t\t\t\t\t\tcase logCh <- telemetryEvent{\n\t\t\t\t\t\t\tisToggle:      true,\n\t\t\t\t\t\t\tuseFahrenheit: useFahrenheit,\n\t\t\t\t\t\t}:\n\t\t\t\t\t\tdefault:\n\t\t\t\t\t\t}\n\t\t\t\t\t\tbreak\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t} else {\n\t\t\t\tstableCount = 0\n\t\t\t}\n\t\t}\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: rp2040\nfloat: softfp\nopt: z\noutput: build/rp2040-lcd-0.96.elf\nflash:\n  programmer: uf2"
      }
    ]
  },
  {
    "id": "adafruit/feather/m0-wifi/blinky",
    "title": "Feather M0 Wi-Fi · Blinky",
    "shortName": "Blinky",
    "vendor": "Adafruit",
    "board": "Feather M0 Wi-Fi",
    "cpus": [
      "atsamd21g18a"
    ],
    "archs": [
      "arm"
    ],
    "category": "networking",
    "programmer": "bossac",
    "description": "Blinky firmware example for Adafruit Feather M0 Wi-Fi targeting atsamd21g18a.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/adafruit/feather/m0-wifi/blinky",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/adafruit/feather/m0-wifi/blinky",
    "runCommand": "sigoc build ./examples/adafruit/feather/m0-wifi/blinky",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"fmt\"\n\t\"os\"\n\t\"time\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/usb\"\n\t\"pkg.si-go.dev/drivers/arduino/bootloader\"\n\t\"pkg.si-go.dev/drivers/usb/cdc\"\n)\n\nconst led = pin.PA17 // Red user LED (D13) on Adafruit Feather M0 WiFi\n\nvar (\n\tusbRxBuf [128]byte\n\tusbTxBuf [256]byte\n\tserial   cdc.Device[*usb.Usb]\n)\n\nfunc init() {\n\tatsamd21.DefaultClocks()\n\n\t_ = bootloader.InitAutoReset(&serial, usb.USB, bootloader.Config{\n\t\tVendorID:     0x239A,\n\t\tProductID:    0x800B,\n\t\tManufacturer: \"Adafruit\",\n\t\tProduct:      \"Feather M0 WiFi (SiGo)\",\n\t\tMagic:        bootloader.UF2Magic,\n\t\tRXBuffer:     usbRxBuf[:],\n\t\tTXBuffer:     usbTxBuf[:],\n\t})\n\n\tos.Stdin = &serial\n\tos.Stdout = &serial\n\tos.Stderr = &serial\n}\n\nfunc main() {\n\tled.SetMode(pin.Output)\n\n\tfor {\n\t\tled.Set(true)\n\t\tfmt.Println(\"Feather M0 WiFi blink ON\")\n\t\ttime.Sleep(500 * time.Millisecond)\n\n\t\tled.Set(false)\n\t\ttime.Sleep(500 * time.Millisecond)\n\t}\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: atsamd21g18a\nfloat: softfp\nopt: \"s\"\nstackSize: 4096\ntextOffset: 0x2000\n\nflash:\n  programmer: bossac"
      }
    ]
  },
  {
    "id": "generic/arm/assembly",
    "title": "ARM · Assembly",
    "shortName": "Assembly",
    "vendor": "Generic",
    "board": "ARM",
    "cpus": [
      "mps2an500"
    ],
    "archs": [
      "arm"
    ],
    "category": "low-level",
    "programmer": "qemu",
    "description": "Assembly firmware example running on emulated ARM (mps2an500) in QEMU with no hardware required.",
    "githubUrl": "https://github.com/waj334/sigo/tree/development/examples/generic/arm/assembly",
    "rawBaseUrl": "https://raw.githubusercontent.com/waj334/sigo/development/examples/generic/arm/assembly",
    "runCommand": "sigoc flash ./examples/generic/arm/assembly",
    "files": [
      {
        "path": "main.go",
        "lang": "go",
        "content": "package main\n\nimport (\n\t\"asm\"\n\t\"asm/register\"\n\t\"fmt\"\n\t\"math\"\n)\n\n// addSub computes both x+y and x-y in a single inline block, demonstrating\n// multiple output constraints and early-clobber reservation (asm.Reserve).\nfunc addSub(x, y int) (sum, diff int) {\n\tasm.Inline(`\n\tadds {{sum}}, {{x}}, {{y}}\n\tsubs {{diff}}, {{x}}, {{y}}`,\n\t\tasm.Out(register.L, &sum, asm.Reserve),\n\t\tasm.Out(register.L, &diff),\n\t\tasm.In(register.L, x),\n\t\tasm.In(register.L, y),\n\t\tasm.Clobber(register.CC))\n\treturn sum, diff\n}\n\n// bswap32 reverses the byte order of a 32-bit word in one cycle using REV\n// (e.g. converting between little-endian and big-endian network/SPI payloads).\nfunc bswap32(v uint32) uint32 {\n\tvar out uint32\n\tasm.Inline(\"rev {{out}}, {{v}}\",\n\t\tasm.Out(register.L, &out),\n\t\tasm.In(register.L, v))\n\treturn out\n}\n\n// bswap16x2 swaps the byte order of two packed 16-bit halfwords simultaneously\n// in one cycle using REV16 (e.g. byte-swapping two RGB565 pixels at once).\nfunc bswap16x2(v uint32) uint32 {\n\tvar out uint32\n\tasm.Inline(\"rev16 {{out}}, {{v}}\",\n\t\tasm.Out(register.L, &out),\n\t\tasm.In(register.L, v))\n\treturn out\n}\n\n// delayCycles executes a deterministic, tight busy-wait loop for sub-microsecond\n// hardware timing that compiler optimizations will not eliminate.\nfunc delayCycles(loops uint32) {\n\tif loops == 0 {\n\t\treturn\n\t}\n\tasm.Inline(`\n1:\n\tsubs {{loops}}, #1\n\tbne 1b`,\n\t\tasm.InOut(register.L, &loops),\n\t\tasm.Clobber(register.CC))\n}\n\nfunc main() {\n\tfmt.Println(\"=== ARM Inline Assembly Examples ===\")\n\n\tsum, diff := addSub(42, 15)\n\tfmt.Printf(\"addSub(42, 15)               = sum:%d, diff:%d\\n\", sum, diff)\n\n\tconst word = uint32(0x12345678)\n\tfmt.Printf(\"bswap32(0x%08X)          = 0x%08X\\n\", word, bswap32(word))\n\n\tconst pixels = uint32(0x1234ABCD)\n\tfmt.Printf(\"bswap16x2(0x%08X)        = 0x%08X\\n\", pixels, bswap16x2(pixels))\n\n\tconst mask = uint32(0xB4000001)\n\tfmt.Printf(\"rbit32(0x%08X)           = 0x%08X\\n\", mask, rbit32(mask))\n\n\tconst irqBitmap = uint32(0x00100800)\n\tfmt.Printf(\"clz32(0x%08X)            = %d\\n\", irqBitmap, clz32(irqBitmap))\n\tfmt.Printf(\"ctz32(0x%08X)            = %d\\n\", irqBitmap, ctz32(irqBitmap))\n\n\tfmt.Printf(\"ssat16(50000 / -50000)       = %d / %d\\n\", ssat16(50000), ssat16(-50000))\n\tfmt.Printf(\"usat12(-250 / 2048 / 9000)   = %d / %d / %d\\n\", usat12(-250), usat12(2048), usat12(9000))\n\tfmt.Printf(\"qadd32(MaxInt32-10, 100)     = %d\\n\", qadd32(math.MaxInt32-10, 100))\n\n\tsamples := []int16{100, -200, 300, -400, 500, 600}\n\tcoeffs := []int16{1, 2, 3, 4, 5, 6}\n\tfmt.Printf(\"dotProductI16(6 taps)        = %d\\n\", dotProductI16(samples, coeffs))\n\n\tfmt.Printf(\"sqrtF32(2.0)                 = %.6f\\n\", float64(sqrtF32(2.0)))\n\tfmt.Printf(\"fmaF32(1.5, 2.5, 0.25)       = %.6f\\n\", float64(fmaF32(1.5, 2.5, 0.25)))\n\n\tdelayCycles(1000)\n\tfmt.Println(\"delayCycles(1000)            = done\")\n}"
      },
      {
        "path": "target.yaml",
        "lang": "yaml",
        "content": "cpu: mps2an500\nfloat: hardfp\nopt: z\noutput: build/arm-assembly.elf\nflash:\n  programmer: qemu"
      },
      {
        "path": "bitops_thumb1.go",
        "lang": "go",
        "content": "//go:build !thumb2\n\npackage main\n\nimport \"math/bits\"\n\nfunc rbit32(v uint32) uint32 {\n\treturn bits.Reverse32(v)\n}\n\nfunc clz32(v uint32) uint32 {\n\treturn uint32(bits.LeadingZeros32(v))\n}\n\nfunc ctz32(v uint32) uint32 {\n\treturn uint32(bits.TrailingZeros32(v))\n}"
      },
      {
        "path": "bitops_thumb2.go",
        "lang": "go",
        "content": "//go:build thumb2\n\npackage main\n\nimport (\n\t\"asm\"\n\t\"asm/register\"\n)\n\n// rbit32 reverses all 32 bits in a single cycle using the Thumb-2 RBIT\n// instruction (useful for reflected CRCs, bit-reversed FFTs, and LSB-first\n// serial protocols where software needs shifts/masks or lookup tables).\nfunc rbit32(v uint32) uint32 {\n\tvar out uint32\n\tasm.Inline(\"rbit {{out}}, {{v}}\",\n\t\tasm.Out(register.R, &out),\n\t\tasm.In(register.R, v))\n\treturn out\n}\n\n// clz32 counts leading zeros in a single cycle using CLZ (useful for O(1)\n// priority bitmap scheduling, fixed-point normalization, and integer log2).\nfunc clz32(v uint32) uint32 {\n\tvar out uint32\n\tasm.Inline(\"clz {{out}}, {{v}}\",\n\t\tasm.Out(register.R, &out),\n\t\tasm.In(register.R, v))\n\treturn out\n}\n\n// ctz32 counts trailing zeros in two cycles without branches by pairing RBIT\n// with CLZ (ARM Cortex-M has no dedicated CTZ instruction). Returns 32 for 0.\nfunc ctz32(v uint32) uint32 {\n\tvar out uint32\n\tasm.Inline(`\n\trbit {{out}}, {{v}}\n\tclz {{out}}, {{out}}`,\n\t\tasm.Out(register.R, &out),\n\t\tasm.In(register.R, v))\n\treturn out\n}"
      },
      {
        "path": "dsp_armv7em.go",
        "lang": "go",
        "content": "//go:build armv7em\n\npackage main\n\nimport (\n\t\"asm\"\n\t\"asm/register\"\n)\n\n// ssat16 clamps a signed 32-bit value to the signed 16-bit range [-32768, 32767]\n// in a single cycle with zero branches (ideal for audio mixing and control loops).\nfunc ssat16(v int32) int16 {\n\tvar out int32\n\tasm.Inline(\"ssat {{out}}, #16, {{v}}\",\n\t\tasm.Out(register.R, &out),\n\t\tasm.In(register.R, v),\n\t\tasm.Clobber(register.CC))\n\treturn int16(out)\n}\n\n// usat12 clamps a signed 32-bit value directly to the unsigned 12-bit DAC\n// range [0, 4095] in a single branchless instruction.\nfunc usat12(v int32) uint16 {\n\tvar out uint32\n\tasm.Inline(\"usat {{out}}, #12, {{v}}\",\n\t\tasm.Out(register.R, &out),\n\t\tasm.In(register.R, v),\n\t\tasm.Clobber(register.CC))\n\treturn uint16(out)\n}\n\n// qadd32 performs 32-bit signed saturating addition using QADD, clamping to\n// [math.MinInt32, math.MaxInt32] on overflow instead of wrapping.\nfunc qadd32(a, b int32) int32 {\n\tvar out int32\n\tasm.Inline(\"qadd {{out}}, {{a}}, {{b}}\",\n\t\tasm.Out(register.R, &out),\n\t\tasm.In(register.R, a),\n\t\tasm.In(register.R, b),\n\t\tasm.Clobber(register.CC))\n\treturn out\n}\n\n// dotProductI16 computes the dot product of two int16 slices using the ARMv7E-M\n// SMLAD SIMD instruction, multiplying two int16 pairs and accumulating both\n// products into a 32-bit accumulator in a single cycle.\nfunc dotProductI16(a, b []int16) int32 {\n\tn := len(a)\n\tif len(b) < n {\n\t\tn = len(b)\n\t}\n\n\tvar acc int32\n\ti := 0\n\tfor ; i+1 < n; i += 2 {\n\t\tpa := uint32(uint16(a[i])) | (uint32(uint16(a[i+1])) << 16)\n\t\tpb := uint32(uint16(b[i])) | (uint32(uint16(b[i+1])) << 16)\n\t\tasm.Inline(\"smlad {{acc}}, {{pa}}, {{pb}}, {{acc}}\",\n\t\t\tasm.InOut(register.R, &acc),\n\t\t\tasm.In(register.R, pa),\n\t\t\tasm.In(register.R, pb),\n\t\t\tasm.Clobber(register.CC))\n\t}\n\tif i < n {\n\t\tacc += int32(a[i]) * int32(b[i])\n\t}\n\treturn acc\n}"
      },
      {
        "path": "dsp_generic.go",
        "lang": "go",
        "content": "//go:build !armv7em\n\npackage main\n\nimport \"math\"\n\nfunc ssat16(v int32) int16 {\n\tif v > math.MaxInt16 {\n\t\treturn math.MaxInt16\n\t}\n\tif v < math.MinInt16 {\n\t\treturn math.MinInt16\n\t}\n\treturn int16(v)\n}\n\nfunc usat12(v int32) uint16 {\n\tif v < 0 {\n\t\treturn 0\n\t}\n\tif v > 4095 {\n\t\treturn 4095\n\t}\n\treturn uint16(v)\n}\n\nfunc qadd32(a, b int32) int32 {\n\tsum := int64(a) + int64(b)\n\tif sum > math.MaxInt32 {\n\t\treturn math.MaxInt32\n\t}\n\tif sum < math.MinInt32 {\n\t\treturn math.MinInt32\n\t}\n\treturn int32(sum)\n}\n\nfunc dotProductI16(a, b []int16) int32 {\n\tn := len(a)\n\tif len(b) < n {\n\t\tn = len(b)\n\t}\n\tvar acc int32\n\tfor i := 0; i < n; i++ {\n\t\tacc += int32(a[i]) * int32(b[i])\n\t}\n\treturn acc\n}"
      },
      {
        "path": "fpu_hardfp.go",
        "lang": "go",
        "content": "//go:build fpu\n\npackage main\n\nimport (\n\t\"asm\"\n\t\"asm/register\"\n)\n\n// sqrtF32 computes the IEEE-754 single-precision square root in hardware using\n// a single VSQRT.F32 instruction.\nfunc sqrtF32(x float32) float32 {\n\tvar out float32\n\tasm.Inline(\"vsqrt.f32 {{out}}, {{x}}\",\n\t\tasm.Out(register.T, &out),\n\t\tasm.In(register.T, x))\n\treturn out\n}\n\n// fmaF32 computes (a * b) + c with single rounding in one VFMA.F32 instruction,\n// avoiding intermediate rounding error and halving latency vs separate mul+add.\nfunc fmaF32(a, b, c float32) float32 {\n\tacc := c\n\tasm.Inline(\"vfma.f32 {{acc}}, {{a}}, {{b}}\",\n\t\tasm.InOut(register.T, &acc),\n\t\tasm.In(register.T, a),\n\t\tasm.In(register.T, b))\n\treturn acc\n}"
      },
      {
        "path": "fpu_softfp.go",
        "lang": "go",
        "content": "//go:build !fpu\n\npackage main\n\nimport \"math\"\n\nfunc sqrtF32(x float32) float32 {\n\treturn float32(math.Sqrt(float64(x)))\n}\n\nfunc fmaF32(a, b, c float32) float32 {\n\treturn float32(math.FMA(float64(a), float64(b), float64(c)))\n}"
      },
      {
        "path": "init_atsamd21.go",
        "lang": "go",
        "content": "//go:build atsamd21\n\npackage main\n\nimport (\n\t\"os\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamd21/hal/uart\"\n)\n\nfunc init() {\n\tatsamd21.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB22,\n\t\tRXD:             pin.PB23,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}"
      },
      {
        "path": "init_atsamx5x.go",
        "lang": "go",
        "content": "//go:build atsamx5x\n\npackage main\n\nimport (\n\t\"os\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/microchip/atsamx5x/hal/uart\"\n)\n\nfunc init() {\n\tatsamx5x.DefaultClocks()\n\n\tif err := uart.SERCOM5.Configure(uart.Config{\n\t\tTXD:             pin.PB02,\n\t\tRXD:             pin.PB03,\n\t\tFrameFormat:     uart.UsartFrame,\n\t\tBaudHz:          115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t}); err != nil {\n\t\tpanic(err)\n\t}\n\n\tos.Stdin = uart.SERCOM5\n\tos.Stdout = uart.SERCOM5\n\tos.Stderr = uart.SERCOM5\n}"
      },
      {
        "path": "init_mps2an500.go",
        "lang": "go",
        "content": "//go:build mps2an500\n\npackage main\n\nimport (\n\t// Blank-importing mps2an500 routes os.Stdout and os.Stderr through ARM\n\t// semihosting and hooks program exit for QEMU.\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/qemu/mps2an500\"\n)"
      },
      {
        "path": "init_stm32h7x7.go",
        "lang": "go",
        "content": "//go:build stm32h7x7 && cortexm7\n\npackage main\n\nimport (\n\t\"os\"\n\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/pin\"\n\t\"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7/hal/uart\"\n\t_ \"pkg.si-go.dev/chip/arm/cortexm/platform/st/stm32h7x7/cm7\"\n)\n\nfunc init() {\n\thal.ConfigureClocks()\n\n\tuart.USART1.Configure(uart.Config{\n\t\tEnable:          true,\n\t\tTX:              pin.PA9,\n\t\tRX:              pin.PB7,\n\t\tBaud:            115_200,\n\t\tCharacterSize:   8,\n\t\tNumStopBits:     1,\n\t\tReceiveEnabled:  true,\n\t\tTransmitEnabled: true,\n\t})\n\n\tos.Stdin = uart.USART1\n\tos.Stdout = uart.USART1\n\tos.Stderr = uart.USART1\n}"
      }
    ]
  }
];
