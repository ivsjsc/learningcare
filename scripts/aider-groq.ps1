param(
    [Parameter(ValueFromRemainingArguments=$true)]
    [string[]]$Args
)

aider --model groq/llama-3.3-70b-versatile @Args
