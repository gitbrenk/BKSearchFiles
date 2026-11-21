import SearchForm from "@/components/SearchForm";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:py-12">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">BKSearchFiles</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Find every file in a folder, and all of its subfolders, that contains your text.
        </p>
      </header>
      <SearchForm />
    </main>
  );
}
