// Loaded into the program with --import. Its clock starts at E2E_NOW and runs
// on from there, so a test gets the same evening at any hour of the real day.
const RealDate = Date;
const ahead = RealDate.parse(process.env.E2E_NOW) - RealDate.now();
const now = () => RealDate.now() + ahead;

globalThis.Date = class extends RealDate {
  constructor(...args) {
    super(...(args.length === 0 ? [now()] : args));
  }

  static now() {
    return now();
  }
};
