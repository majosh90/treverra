import { useFieldArray, type Control } from "react-hook-form";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { PostFormValues } from "@/lib/posts/transforms";

interface FAQRepeatingFieldsetProps {
  control: Control<PostFormValues>;
  disabled?: boolean;
}

export function FAQRepeatingFieldset({ control, disabled }: FAQRepeatingFieldsetProps) {
  const { fields, append, remove } = useFieldArray({ control, name: "faqs" });

  return (
    <div className="space-y-4">
      {fields.length === 0 && (
        <p className="text-sm text-muted-foreground italic">
          No FAQs yet. Click "Add FAQ" to add one.
        </p>
      )}

      {fields.map((field, index) => (
        <div
          key={field.id}
          className="rounded-lg border border-border bg-card p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-muted-foreground">
              FAQ #{index + 1}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11 text-muted-foreground hover:text-destructive"
              aria-label={`Remove FAQ #${index + 1}`}
              disabled={disabled}
              onClick={() => remove(index)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <FormField
            control={control}
            name={`faqs.${index}.question`}
            render={({ field: f }) => (
              <FormItem>
                <FormLabel>Question</FormLabel>
                <FormControl>
                  <Input {...f} className="h-11" maxLength={300} disabled={disabled} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name={`faqs.${index}.answer`}
            render={({ field: f }) => (
              <FormItem>
                <FormLabel>Answer</FormLabel>
                <FormControl>
                  <Textarea {...f} rows={3} maxLength={2000} disabled={disabled} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      ))}

      <Button
        type="button"
        variant="secondary"
        className="h-11 w-full"
        disabled={disabled || fields.length >= 20}
        onClick={() => append({ question: "", answer: "" })}
      >
        <Plus className="h-4 w-4" />
        Add FAQ
      </Button>
    </div>
  );
}
