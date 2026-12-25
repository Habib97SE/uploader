import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

export function FilesLoadError({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Could not load files</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}
