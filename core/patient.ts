const MOST_TRIES = 10;

export async function patient<T>(work: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await work();
    } catch (error) {
      if (tries === MOST_TRIES || !/throttled/i.test(String(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * tries + Math.random() * 1000));
    }
  }
}
